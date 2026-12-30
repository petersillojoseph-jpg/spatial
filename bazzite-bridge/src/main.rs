mod control;
mod extend;
mod media;
mod pairing;
mod stream;
mod voice;
mod workspace;
use anyhow::{Context, Result, bail, ensure};
use ashpd::desktop::{
    PersistMode, ResponseError,
    screencast::{CursorMode, Screencast, SelectSourcesOptions, SourceType},
};
use futures_util::StreamExt;
use media::{Encoder, Source};
use std::{net::SocketAddrV4, os::fd::AsFd, time::Duration};
use tokio::signal::unix::{SignalKind, signal};

const HELP: &str = "screen-bridge probe
screen-bridge test [--encoder auto|nvenc|vaapi] [--seconds 1..300]
screen-bridge capture [--encoder auto|nvenc|vaapi] [--seconds 1..300]
screen-bridge extend
screen-bridge mirror [--seconds N] [--encoder auto|nvenc|vaapi]
screen-bridge preview [--seconds 1..300] [--encoder auto|nvenc|vaapi]
screen-bridge stream [--pattern | --control] [--bind PRIVATE_IPV4] [--port 8477] [--seconds N] [--encoder auto|nvenc|vaapi]

probe reads portal capabilities. test encodes and decodes a synthetic pattern (default 5s).
capture opens GNOME's single-source picker, encodes locally for 30s by default, then stops.
extend creates a temporary virtual monitor for local JARVIS (private pointer pipe on stdin).
mirror opens the local 3D workspace, then asks you to choose a monitor or window after pairing.
preview opens the browser receiver with a synthetic loopback stream.
stream pairs one browser. Live shares run until stopped unless --seconds is set. Default 127.0.0.1, LAN requires an explicit private address.
Use --pattern to send synthetic video without opening the picker.
Use --control with --bind to request GNOME keyboard and pointer access to a monitor. Local mirror offers optional Jarvis voice via Codex.
No recording. View only by default. Press Ctrl+C to stop.";

#[derive(Debug, PartialEq, Eq)]
enum Command {
    Help,
    Probe,
    Test,
    Capture,
    Stream,
    Mirror,
    Extend,
    Preview,
}

#[derive(Debug)]
struct Options {
    command: Command,
    seconds: u32,
    encoder: Option<Encoder>,
    bind: SocketAddrV4,
    pattern: bool,
    control: bool,
}

fn parse(mut args: impl Iterator<Item = String>) -> Result<Options> {
    let command = match args.next().as_deref() {
        Some("probe") => Command::Probe,
        Some("extend") => Command::Extend,
        Some("mirror") => Command::Mirror,
        Some("preview") => Command::Preview,
        Some("stream") => Command::Stream,
        Some("test") => Command::Test,
        Some("capture") => Command::Capture,
        Some("-h" | "--help") | None => Command::Help,
        _ => bail!("Unknown mode. {HELP}"),
    };
    let mut seconds = match command {
        Command::Capture => 30,
        Command::Preview => 300,
        Command::Stream | Command::Mirror | Command::Extend => 0, // No automatic stop for live video.
        _ => 5,
    };
    let mut bind = SocketAddrV4::new(std::net::Ipv4Addr::LOCALHOST, 8477);
    let mut control = false;
    let mut pattern = command == Command::Preview;
    if matches!(
        command,
        Command::Mirror | Command::Preview | Command::Extend
    ) {
        bind.set_port(0);
    }
    let mut encoder = None;
    while let Some(arg) = args.next() {
        ensure!(
            matches!(
                command,
                Command::Capture
                    | Command::Test
                    | Command::Stream
                    | Command::Mirror
                    | Command::Preview
            ),
            "Unexpected arguments. {HELP}"
        );
        if command == Command::Stream && arg == "--pattern" {
            pattern = true;
            continue;
        }
        if command == Command::Stream && arg == "--control" {
            control = true;
            continue;
        }
        let value = args.next().context("Missing option value")?;
        match arg.as_str() {
            "--bind" if command == Command::Stream => {
                bind.set_ip(value.parse()?);
                ensure!(
                    bind.ip().is_private() || bind.ip().is_loopback(),
                    "Bind to one private LAN IPv4 or loopback address"
                );
            }
            "--port" if command == Command::Stream => bind.set_port(value.parse()?),
            "--seconds" => {
                seconds = value.parse()?;
                ensure!(seconds > 0, "Choose a positive duration");
            }
            "--encoder" => {
                encoder = match value.as_str() {
                    "auto" => None,
                    "nvenc" => Some(Encoder::Nvenc),
                    "vaapi" => Some(Encoder::Vaapi),
                    _ => bail!("Choose auto, nvenc or vaapi"),
                }
            }
            _ => bail!("Unknown option. {HELP}"),
        }
    }
    if control {
        ensure!(
            !pattern && bind.ip().is_private(),
            "Control needs a private LAN address and a real monitor"
        );
    }
    if pattern || matches!(command, Command::Test | Command::Capture) {
        ensure!(
            seconds <= 300,
            "Tests and previews support up to 300 seconds"
        );
    }
    if pattern && seconds == 0 {
        seconds = 300;
    }
    Ok(Options {
        control,
        command,
        bind,
        pattern,
        seconds,
        encoder,
    })
}

async fn portal() -> Result<(Screencast, SelectSourcesOptions)> {
    let proxy = Screencast::new()
        .await
        .context("Run in your logged-in Wayland session")?;
    let sources =
        proxy.available_source_types().await? & (SourceType::MONITOR | SourceType::WINDOW);
    ensure!(
        !sources.is_empty(),
        "No monitor or window capture available"
    );
    let cursor = if proxy
        .available_cursor_modes()
        .await?
        .contains(CursorMode::EMBEDDED)
    {
        CursorMode::EMBEDDED
    } else {
        CursorMode::HIDDEN
    };
    let options = match (
        sources.contains(SourceType::MONITOR),
        sources.contains(SourceType::WINDOW),
    ) {
        (true, true) => "monitor or window",
        (true, false) => "monitor",
        _ => "window",
    };
    let pointer = if cursor == CursorMode::EMBEDDED {
        "embedded"
    } else {
        "hidden"
    };
    println!(
        "ScreenCast v{} · {options} · cursor {pointer}",
        proxy.version()
    );
    let selection = SelectSourcesOptions::default()
        .set_sources(sources)
        .set_multiple(false)
        .set_cursor_mode(cursor)
        .set_persist_mode(PersistMode::DoNot);
    Ok((proxy, selection))
}

async fn capture(
    encoder: Encoder,
    seconds: u32,
    feed: Option<media::Feed>,
    network: impl Future<Output = Result<()>>,
) -> Result<()> {
    let (proxy, selection) = portal().await?;
    let session = proxy.create_session(Default::default()).await?;
    let start = async {
        proxy
            .select_sources(&session, selection)
            .await?
            .response()?;
        println!("Choose one window or monitor in GNOME. Cancel to exit.");
        let reply = proxy
            .start(&session, None, Default::default())
            .await?
            .response()?;
        let [stream] = reply.streams() else {
            bail!("Expected exactly one selected source")
        };
        let remote = proxy
            .open_pipe_wire_remote(&session, Default::default())
            .await?;
        let mode = if feed.is_some() {
            "sharing with paired viewer"
        } else {
            "local encoding"
        };
        println!("Capture active · video only · {mode} · Ctrl+C to stop");
        media::run(
            Source::Portal {
                fd: remote.as_fd(),
                node: stream.pipe_wire_node_id(),
                serial: stream.pipewire_serial(),
                extended: false,
            },
            encoder,
            seconds,
            feed,
        )
        .await
    };
    guard(&session, start, network).await
}

async fn guard<T: ashpd::desktop::SessionPortal>(
    session: &ashpd::desktop::Session<T>,
    start: impl Future<Output = Result<()>>,
    network: impl Future<Output = Result<()>>,
) -> Result<()> {
    let bus = zbus::Connection::session().await?;
    let saver = zbus::Proxy::new(
        &bus,
        "org.gnome.ScreenSaver",
        "/org/gnome/ScreenSaver",
        "org.gnome.ScreenSaver",
    )
    .await?;
    let mut locks = saver.receive_signal("ActiveChanged").await?;
    ensure!(
        !saver.call::<_, _, bool>("GetActive", &()).await?,
        "Unlock GNOME before capture"
    );
    let system = zbus::Connection::system().await?;
    let login = zbus::Proxy::new(
        &system,
        "org.freedesktop.login1",
        "/org/freedesktop/login1",
        "org.freedesktop.login1.Manager",
    )
    .await?;
    let mut sleep = login.receive_signal("PrepareForSleep").await?;
    let result = async {
        let closed = session.receive_closed().await?;
        tokio::pin!(closed);
        tokio::select! {
            biased;
            _=locks.next()=>println!("Screen lock changed. Capture stopped."),
            _=sleep.next()=>println!("Power state changed. Capture stopped."),
            _=closed.next()=>println!("Portal session closed. Capture stopped."),
            _=stop()=>println!("Stopped."),
            result=network=>result?,
            result=start=>result?,
        }
        Ok::<_, anyhow::Error>(())
    }
    .await;
    // Dropping the connection on exit also revokes the grant if the portal went away.
    let _ = tokio::time::timeout(Duration::from_secs(2), session.close()).await;
    if matches!(
        result
            .as_ref()
            .err()
            .and_then(|e| e.downcast_ref::<ashpd::Error>()),
        Some(ashpd::Error::Response(ResponseError::Cancelled))
    ) {
        println!("Selection cancelled.");
        return Ok(());
    }
    result?;
    println!("Capture finished.");
    Ok(())
}

async fn stop() {
    let mut term = signal(SignalKind::terminate()).expect("SIGTERM handler");
    let mut hup = signal(SignalKind::hangup()).expect("SIGHUP handler");
    tokio::select! {
        _ = term.recv() => {},
        _ = hup.recv() => {},
        _ = tokio::signal::ctrl_c() => {},
    }
}
#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<()> {
    let args = parse(std::env::args().skip(1))?;
    if args.command == Command::Help {
        println!("{HELP}");
        return Ok(());
    }
    gst::init()?;
    if args.command == Command::Probe {
        portal().await?;
        for name in [
            "pipewiresrc",
            "nvh264enc",
            "vah264enc",
            "h264parse",
            "avdec_h264",
        ] {
            println!(
                "{name} · {}",
                if gst::ElementFactory::find(name).is_some() {
                    "installed"
                } else {
                    "missing"
                }
            );
        }
        return Ok(());
    }
    let duration = if args.command == Command::Test {
        args.seconds
    } else {
        1
    };
    let encoder = tokio::select! {
        _=stop()=>return Ok(()),
        chosen=media::choose(args.encoder,duration)=>chosen?,
    };
    if args.command == Command::Capture {
        capture(encoder, args.seconds, None, std::future::pending()).await?
    } else if matches!(
        args.command,
        Command::Stream | Command::Mirror | Command::Preview | Command::Extend
    ) {
        stream::run(args, encoder).await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn options(input: &str) -> Result<Options> {
        parse(input.split_whitespace().map(str::to_owned))
    }
    #[test]
    fn extension_is_local_and_exclusive() {
        let arg = options("extend").unwrap();
        assert!(
            arg.bind.ip().is_loopback() && arg.bind.port() == 0 && !arg.control && !arg.pattern
        );
        assert_eq!(arg.seconds, 0);
        for bad in [
            "extend --bind 192.168.1.1",
            "extend --control",
            "extend --pattern",
            "extend --port 9000",
        ] {
            assert!(options(bad).is_err());
        }
    }
    #[test]
    fn capture_is_explicit_and_bounded() {
        assert_eq!(options("").unwrap().command, Command::Help);
        assert_eq!(options("capture").unwrap().seconds, 30);
        for input in [
            "capture --seconds 0",
            "capture --seconds 301",
            "test --seconds -1",
            "probe --capture",
            "capture --node 5",
            "capture --encoder fakesink",
        ] {
            assert!(options(input).is_err(), "{input}");
        }
    }
    #[test]
    fn sharing_is_explicit() {
        assert_eq!(options("stream").unwrap().seconds, 0);
        assert_eq!(options("mirror").unwrap().seconds, 0);
        assert_eq!(options("stream --pattern").unwrap().seconds, 300);
        assert_eq!(options("stream --seconds 3600").unwrap().seconds, 3600);
        assert!(options("stream --seconds 3600 --pattern").is_err());
        assert_eq!(options("mirror --seconds 12").unwrap().seconds, 12);
        let remote = options("stream --control --bind 192.168.0.2").unwrap();
        assert!(remote.control && remote.seconds == 0);
        assert!(!options("stream --bind 192.168.0.2").unwrap().control);
        for args in [
            "stream --control",
            "stream --control --bind 192.168.0.2 --pattern",
            "mirror --control",
            "preview --control",
        ] {
            assert!(options(args).is_err());
        }
        let mirror = options("mirror").unwrap();
        assert!(!mirror.pattern && mirror.bind.ip().is_loopback());
        assert_eq!(mirror.bind.port(), 0);
        assert!(options("mirror --bind 192.168.1.2").is_err());
        assert!(options("mirror --pattern").is_err());
        let preview = options("preview").unwrap();
        assert!(preview.pattern && preview.bind.ip().is_loopback());
        assert_eq!(preview.bind.port(), 0);
        assert!(options("preview --bind 192.168.1.2").is_err());
        let args = options("stream --pattern").unwrap();
        assert!(args.bind.ip().is_loopback() && args.pattern);
        assert!(!options("stream --bind 192.168.1.2").unwrap().pattern);
        for input in [
            "stream --bind 0.0.0.0",
            "stream --bind 8.8.8.8",
            "stream --bind ::",
            "test --bind 127.0.0.1",
            "capture --pattern",
        ] {
            assert!(options(input).is_err(), "{input}");
        }
    }
    #[test]
    fn encoder_selection() {
        assert_eq!(options("test").unwrap().encoder, None);
        assert_eq!(
            options("test --encoder vaapi").unwrap().encoder,
            Some(Encoder::Vaapi)
        );
    }
}

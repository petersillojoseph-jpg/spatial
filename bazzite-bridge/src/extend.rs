// Local room only. Move the real cursor once on entry. GNOME owns focus,
// mouse buttons and keyboard input throughout, including after the move.
use crate::media::{self, Encoder, Feed, Source};
use anyhow::{Result, bail, ensure};
use ashpd::desktop::{
    PersistMode,
    remote_desktop::{DeviceType, RemoteDesktop, SelectDevicesOptions},
    screencast::{CursorMode, Screencast, SelectSourcesOptions, SourceType},
};
use std::{io::Read, os::fd::AsFd, time::Duration};
use tokio::sync::mpsc;

fn coordinate(bytes: [u8; 4], extent: i32) -> Result<f64> {
    let fraction = u32::from_be_bytes(bytes);
    ensure!(
        fraction <= 1_000_000 && extent > 0,
        "Invalid desktop coordinate"
    );
    Ok((f64::from(fraction) * f64::from(extent) / 1_000_000.).min(f64::from(extent - 1)))
}

// A private pipe from Electron, never a network message. A blocking stdin
// task on Tokio's pool would keep the runtime alive after portal revocation.
fn points() -> mpsc::Receiver<[u8; 8]> {
    let (tx, rx) = mpsc::channel(1);
    std::thread::spawn(move || {
        let mut input = std::io::stdin().lock();
        let mut point = [0; 8];
        while input.read_exact(&mut point).is_ok() {
            if tx.try_send(point).is_err() {
                break;
            }
        }
    });
    rx
}

pub async fn share(
    encoder: Encoder,
    feed: Feed,
    network: impl Future<Output = Result<()>>,
) -> Result<()> {
    let bus = zbus::Connection::session().await?;
    let cast = Screencast::with_connection(bus.clone()).await?;
    let desktop = RemoteDesktop::with_connection(bus).await?;
    ensure!(
        cast.available_source_types()
            .await?
            .contains(SourceType::VIRTUAL)
            && cast
                .available_cursor_modes()
                .await?
                .contains(CursorMode::EMBEDDED)
            && desktop
                .available_device_types()
                .await?
                .contains(DeviceType::POINTER),
        "Virtual desktop with visible pointer unavailable"
    );
    let session = desktop.create_session(Default::default()).await?;
    let start = async {
        desktop
            .select_devices(
                &session,
                SelectDevicesOptions::default()
                    .set_devices(DeviceType::POINTER)
                    .set_persist_mode(PersistMode::DoNot),
            )
            .await?
            .response()?;
        cast.select_sources(
            &session,
            SelectSourcesOptions::default()
                .set_sources(SourceType::VIRTUAL)
                .set_multiple(false)
                .set_cursor_mode(CursorMode::EMBEDDED)
                .set_persist_mode(PersistMode::DoNot),
        )
        .await?
        .response()?;
        let reply = desktop
            .start(&session, None, Default::default())
            .await?
            .response()?;
        let [stream] = reply.streams() else {
            bail!("Expected one virtual display")
        };
        ensure!(
            stream.source_type() == Some(SourceType::VIRTUAL),
            "Expected a virtual monitor"
        );
        // Virtual outputs may not exist until the PipeWire consumer sets caps.
        let (width, height) = stream.size().unwrap_or((1920, 1080));
        ensure!(width > 0 && height > 0, "Invalid monitor size");
        let pipe = cast
            .open_pipe_wire_remote(&session, Default::default())
            .await?;
        let node = stream.pipe_wire_node_id();
        let source = Source::Portal {
            fd: pipe.as_fd(),
            node,
            serial: stream.pipewire_serial(),
            extended: true,
        };
        let input = async {
            // If pointer access was declined the user can still cross the
            // shared display edge with their physical mouse.
            let mut enabled = reply.devices().contains(DeviceType::POINTER);
            if enabled {
                println!("Virtual pointer ready");
            } else {
                println!("Use desktop edge");
            }
            let mut rx = points();
            while let Some([a, b, c, d, e, f, g, h]) = rx.recv().await {
                let x = coordinate([a, b, c, d], width)?;
                let y = coordinate([e, f, g, h], height)?;
                if enabled {
                    let moved = desktop.notify_pointer_motion_absolute(
                        &session,
                        node,
                        x,
                        y,
                        Default::default(),
                    );
                    enabled = matches!(
                        tokio::time::timeout(Duration::from_secs(1), moved).await,
                        Ok(Ok(()))
                    );
                }
                if !enabled {
                    println!("Use desktop edge");
                }
            }
            Ok(())
        };
        tokio::select! {
            result = media::run(source, encoder, 0, Some(feed)) => result,
            result = input => result,
        }
    };
    crate::guard(&session, start, network).await
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bounded_handoff() {
        let at = |v: u32| coordinate(v.to_be_bytes(), 1920);
        assert_eq!(at(0).unwrap(), 0.);
        assert_eq!(at(500_000).unwrap(), 960.);
        assert_eq!(at(1_000_000).unwrap(), 1919.);
        assert!(at(1_000_001).is_err());
        assert!(coordinate([0; 4], 0).is_err());
    }
}

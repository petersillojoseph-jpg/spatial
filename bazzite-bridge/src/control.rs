// Only an explicitly paired TLS viewer can enter this path. The session belongs
// to GNOME and is never saved. There is no system-wide input device or shell.
use crate::media::{self, Encoder, Feed, Source};
use anyhow::{Context, Result, bail, ensure};
use ashpd::desktop::{
    PersistMode, Session,
    remote_desktop::{Axis, DeviceType, KeyState, RemoteDesktop, SelectDevicesOptions},
    screencast::{CursorMode, Screencast, SelectSourcesOptions, SourceType},
};
use axum::extract::ws::{Message, WebSocket};
use serde_json::{Value, json};
use std::{
    os::fd::AsFd,
    time::{Duration, Instant},
};
use tokio::{sync::watch, time::timeout};

// GNOME drops the idle inhibitor when this dedicated connection goes away.
// Ask only for idle prevention (8), never inhibit an explicit suspend or lock.
async fn prevent_idle() -> Result<zbus::Connection> {
    let bus = zbus::Connection::session().await?;
    bus.call_method(
        Some("org.gnome.SessionManager"),
        "/org/gnome/SessionManager",
        Some("org.gnome.SessionManager"),
        "Inhibit",
        &("Screen Viewer", 0u32, "Watching a shared desktop", 8u32),
    )
    .await?;
    Ok(bus)
}

async fn display_power(mut viewing: watch::Receiver<bool>) {
    let mut inhibitor = None;
    loop {
        let visible = match timeout(Duration::from_secs(25), viewing.changed()).await {
            Ok(Ok(())) => *viewing.borrow_and_update(),
            Ok(Err(_)) => break,
            Err(_) => false,
        };
        if !visible {
            inhibitor = None;
        } else if inhibitor.is_none() {
            inhibitor = timeout(Duration::from_secs(1), prevent_idle())
                .await
                .ok()
                .and_then(Result::ok);
        }
    }
}

pub async fn share(
    ws: &mut WebSocket,
    encoder: Encoder,
    seconds: u32,
    feed: Feed,
    network: impl Future<Output = Result<()>>,
) -> Result<()> {
    let bus = zbus::Connection::session().await?;
    let cast = Screencast::with_connection(bus.clone()).await?;
    let desktop = RemoteDesktop::with_connection(bus).await?;
    let devices = DeviceType::KEYBOARD | DeviceType::POINTER;
    ensure!(
        desktop.available_device_types().await?.contains(devices),
        "GNOME needs keyboard and pointer support"
    );
    let session = desktop.create_session(Default::default()).await?;
    let start = async {
        let grant = async {
            desktop
                .select_devices(
                    &session,
                    SelectDevicesOptions::default()
                        .set_devices(devices)
                        .set_persist_mode(PersistMode::DoNot),
                )
                .await?
                .response()?;
            cast.select_sources(
                &session,
                SelectSourcesOptions::default()
                    .set_sources(SourceType::MONITOR)
                    .set_multiple(false)
                    .set_cursor_mode(CursorMode::EMBEDDED)
                    .set_persist_mode(PersistMode::DoNot),
            )
            .await?
            .response()?;
            println!(
                "Choose one monitor in GNOME. Keyboard input goes to the focused PC app, even on another monitor. Cancel to exit."
            );
            desktop
                .start(&session, None, Default::default())
                .await?
                .response()
        };
        let reply = tokio::select! {
            result = crate::stream::monitor(ws,false) => return result,
            result = grant => result?,
        };
        ensure!(
            reply.devices().contains(devices),
            "Keyboard and pointer permission was not granted"
        );
        let [stream] = reply.streams() else {
            bail!("Select one monitor for remote control")
        };
        ensure!(
            stream
                .source_type()
                .is_none_or(|t| t == SourceType::MONITOR),
            "Expected a monitor"
        );
        let (width, height) = stream
            .size()
            .context("GNOME did not report the monitor size")?;
        ensure!(width > 0 && height > 0, "Invalid monitor size");
        let pipe = cast
            .open_pipe_wire_remote(&session, Default::default())
            .await?;
        let node = stream.pipe_wire_node_id();
        let source = Source::Portal {
            fd: pipe.as_fd(),
            node,
            serial: stream.pipewire_serial(),
            extended: false,
        };
        let mut input = Input {
            desktop: &desktop,
            session: &session,
            node,
            width,
            height,
            held: vec![],
            active: false,
        };
        println!("Monitor shared · visible viewer keeps PC awake · Ctrl+C to stop");
        let (viewing, visible) = watch::channel(false);
        let result = tokio::select! {
            result = input.listen(ws, viewing) => result,
            _ = display_power(visible) => Ok(()),
            result = media::run(source,encoder,seconds,Some(feed)) => result,
        };
        let _ = timeout(Duration::from_millis(400), input.release()).await;
        result
    };
    crate::guard(&session, start, network).await
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Switch {
    Key(i32),
    Button(i32),
}
#[derive(Debug, PartialEq)]
enum Event {
    Viewing(bool),
    Focus,
    Release,
    Alive,
    Move(f64, f64),
    Relative(f64, f64),
    Scroll(Axis, i32),
    Toggle(Switch, bool),
}

fn parse(text: &str) -> Option<Event> {
    if text.len() > 96 {
        return None;
    }
    let v: Value = serde_json::from_str(text).ok()?;
    let args = v.as_array()?;
    let kind = args.first()?.as_str()?;
    match (kind, &args[1..]) {
        ("focus", []) => Some(Event::Focus),
        ("release", []) => Some(Event::Release),
        ("alive", []) => Some(Event::Alive),
        ("viewing", [visible]) => Some(Event::Viewing(visible.as_bool()?)),
        ("move", [x, y]) => {
            let (x, y) = (x.as_f64()?, y.as_f64()?);
            ((0.0..=1.).contains(&x) && (0.0..=1.).contains(&y)).then_some(Event::Move(x, y))
        }
        ("relative", [dx, dy]) => {
            let (dx, dy) = (dx.as_f64()?, dy.as_f64()?);
            (dx.abs() <= 2048. && dy.abs() <= 2048. && (dx != 0. || dy != 0.))
                .then_some(Event::Relative(dx, dy))
        }
        ("scroll", [axis, steps]) => {
            let axis = match axis.as_u64()? {
                0 => Axis::Vertical,
                1 => Axis::Horizontal,
                _ => return None,
            };
            let n = i32::try_from(steps.as_i64()?).ok()?;
            ((-8..=8).contains(&n) && n != 0).then_some(Event::Scroll(axis, n))
        }
        ("button", [which, down]) => {
            let code = match which.as_u64()? {
                0 => 272,
                1 => 274,
                2 => 273,
                _ => return None,
            };
            Some(Event::Toggle(Switch::Button(code), down.as_bool()?))
        }
        ("key", [key, down]) => {
            // Standard evdev keyboard keys only, excluding power, SysRq and media keys.
            let code = i32::try_from(key.as_u64()?).ok()?;
            if !matches!(code,1..=83|86..=88|96..=98|100|102..=111|125..=126) {
                return None;
            }
            Some(Event::Toggle(Switch::Key(code), down.as_bool()?))
        }
        _ => None,
    }
}

struct Input<'a> {
    desktop: &'a RemoteDesktop,
    session: &'a Session<RemoteDesktop>,
    node: u32,
    width: i32,
    height: i32,
    held: Vec<Switch>,
    active: bool,
}
impl Input<'_> {
    async fn toggle(&self, switch: Switch, down: bool) -> Result<()> {
        let state = if down {
            KeyState::Pressed
        } else {
            KeyState::Released
        };
        match switch {
            Switch::Button(code) => {
                self.desktop
                    .notify_pointer_button(self.session, code, state, Default::default())
                    .await?
            }
            Switch::Key(code) => {
                self.desktop
                    .notify_keyboard_keycode(self.session, code, state, Default::default())
                    .await?
            }
        }
        Ok(())
    }
    async fn release(&mut self) -> Result<()> {
        self.active = false;
        while let Some(key) = self.held.pop() {
            self.toggle(key, false).await?
        }
        Ok(())
    }
    async fn dispatch(&mut self, event: Event) -> Result<()> {
        match event {
            Event::Release => self.release().await?,
            Event::Focus => self.active = true,
            _ if !self.active => bail!("Input without viewer focus"),
            Event::Alive | Event::Viewing(_) => {}
            Event::Move(x, y) => {
                let coord = |v: f64, n: i32| (v * f64::from(n)).min(f64::from(n - 1));
                self.desktop
                    .notify_pointer_motion_absolute(
                        self.session,
                        self.node,
                        coord(x, self.width),
                        coord(y, self.height),
                        Default::default(),
                    )
                    .await?;
            }
            Event::Relative(dx, dy) => {
                self.desktop
                    .notify_pointer_motion(self.session, dx, dy, Default::default())
                    .await?;
            }
            Event::Scroll(axis, steps) => {
                self.desktop
                    .notify_pointer_axis_discrete(self.session, axis, steps, Default::default())
                    .await?
            }
            Event::Toggle(key, down) => {
                if self.held.contains(&key) != down {
                    if down {
                        ensure!(self.held.len() < 16, "Too many concurrent inputs");
                        self.held.push(key);
                    }
                    self.toggle(key, down).await?;
                    if !down {
                        self.held.retain(|k| *k != key)
                    }
                }
            }
        }
        Ok(())
    }
    async fn listen(&mut self, ws: &mut WebSocket, viewing: watch::Sender<bool>) -> Result<()> {
        let grant = json!({"control":[self.width,self.height]});
        ws.send(Message::Text(grant.to_string().into())).await?;
        let mut ping = tokio::time::interval(Duration::from_secs(1));
        let mut pong = Instant::now();
        let mut last = Instant::now();
        let mut rate = Instant::now();
        let mut count = 0;
        loop {
            tokio::select! {
                _=ping.tick()=>{
                    if pong.elapsed()>=Duration::from_secs(6) {break}
                    if self.active && last.elapsed()>=Duration::from_secs(3) {
                        self.release().await?;
                        ws.send(Message::Text(r#"{"paused":true}"#.into())).await?;
                    }
                    ws.send(Message::Ping(Default::default())).await?;
                }
                message=ws.recv()=>match message {
                    Some(Ok(Message::Pong(_)))=>pong=Instant::now(),
                    Some(Ok(Message::Text(text)))=>{
                        if rate.elapsed()>=Duration::from_secs(1) {rate=Instant::now();count=0;}
                        count+=1;
                        ensure!(count<=400,"Input rate exceeded");
                        let event=parse(&text).context("Invalid input")?;
                        // Watching must not refresh the held-key timeout or enable input.
                        if let Event::Viewing(visible) = event {
                            viewing.send_replace(visible);
                            continue;
                        }
                        last=Instant::now();
                        timeout(Duration::from_secs(1),self.dispatch(event)).await??;
                    }
                    _=>break,
                }
            }
        }
        println!("Viewer disconnected.");
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_bounded_input_events() {
        for text in [
            r#"["key",116,true]"#,
            r#"["key",30,"yes"]"#,
            r#"["button",5,true]"#,
            r#"["scroll",0,10]"#,
            r#"["scroll",1,-2147483648]"#,
            r#"["move",1.1,0]"#,
            r#"["move",0,-1]"#,
            r#"["relative",0,0]"#,
            r#"["relative",-2049,0]"#,
            r#"["relative",0,2048.01]"#,
            r#"["relative",1e999,1]"#,
            r#"["relative","-10",1]"#,
            r#"["relative",1]"#,
            r#"["focus",1]"#,
            r#"["viewing",1]"#,
            r#"["shell","ls"]"#,
            "[]",
            "false",
            "{}",
        ] {
            assert_eq!(parse(text), None);
        }
        assert_eq!(
            parse(r#"["relative",-2048,0.5]"#),
            Some(Event::Relative(-2048., 0.5))
        );
        assert_eq!(
            parse(r#"["key",30,true]"#),
            Some(Event::Toggle(Switch::Key(30), true))
        );
        assert_eq!(
            parse(r#"["button",2,false]"#),
            Some(Event::Toggle(Switch::Button(273), false))
        );
    }
}

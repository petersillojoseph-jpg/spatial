// Local room only. Ordinary entry moves the cursor. A double pinch may also
// focus the indicated window with one click. Keyboard input stays native.
use crate::media::{self, Encoder, Feed, Source};
use anyhow::{Result, bail, ensure};
use ashpd::desktop::{
    PersistMode,
    remote_desktop::{DeviceType, KeyState, RemoteDesktop, SelectDevicesOptions},
    screencast::{CursorMode, Screencast, SelectSourcesOptions, SourceType},
};
use std::{io::Read, os::fd::AsFd, time::Duration};
use tokio::sync::mpsc;

// A coordinate in millionths always fits in 24 bits. Use the spare byte for the action.
// Keep op 0 compatible with older desktop clients. No arbitrary button codes.
#[derive(Debug, PartialEq)]
enum Action {
    Move(f64, f64, bool),
    Confirm,
    Return(f64, f64),
    Drag(f64, f64),
}

fn decode([op, b, c, d, e, f, g, h]: [u8; 8], width: i32, height: i32) -> Result<Action> {
    match op {
        0 | 1 => Ok(Action::Move(
            coordinate([0, b, c, d], width)?,
            coordinate([e, f, g, h], height)?,
            op == 1,
        )),
        2 if [b, c, d, e, f, g, h] == [0; 7] => Ok(Action::Confirm),
        3 | 4 => {
            let dx = i32::from_be_bytes([if b & 128 != 0 { 255 } else { 0 }, b, c, d]);
            let dy = i32::from_be_bytes([e, f, g, h]);
            ensure!(
                dx.unsigned_abs() <= 16384 && dy.unsigned_abs() <= 16384,
                "Invalid return distance"
            );
            Ok(if op == 3 {
                Action::Return(dx.into(), dy.into())
            } else {
                Action::Drag(dx.into(), dy.into())
            })
        }
        _ => bail!("Invalid desktop action"),
    }
}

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
                println!("Transfer supported");
                println!("Pinch supported");
                println!("Virtual pointer ready");
            } else {
                println!("Use desktop edge");
            }
            let mut rx = points();
            let mut armed = None;
            let mut entered = false;
            while let Some(frame) = rx.recv().await {
                if !enabled {
                    continue;
                }
                let pending = armed.take();
                let result = async {
                    match decode(frame, width, height)? {
                        Action::Move(x, y, pinch) => {
                            desktop
                                .notify_pointer_motion_absolute(
                                    &session,
                                    node,
                                    x,
                                    y,
                                    Default::default(),
                                )
                                .await?;
                            entered = pinch;
                            if pinch {
                                armed = Some(std::time::Instant::now());
                                println!("Pinch positioned");
                            }
                        }
                        Action::Confirm => {
                            // Electron must first verify that the real cursor landed
                            // on the requested point of the newly added display.
                            if pending.is_some_and(|time: std::time::Instant| {
                                time.elapsed() < Duration::from_millis(500)
                            }) {
                                for state in [KeyState::Pressed, KeyState::Released] {
                                    desktop
                                        .notify_pointer_button(
                                            &session,
                                            272,
                                            state,
                                            Default::default(),
                                        )
                                        .await?;
                                }
                                println!("Pinch clicked");
                            }
                        }
                        // A drag requires the same verified, single-use landing
                        // as a pinch. No IPC operation leaves a button held.
                        Action::Drag(dx, dy) => {
                            if pending.is_some_and(|t| t.elapsed() < Duration::from_millis(500)) {
                                desktop
                                    .notify_pointer_button(
                                        &session,
                                        272,
                                        KeyState::Pressed,
                                        Default::default(),
                                    )
                                    .await?;
                                // Pull away from the title bar before crossing the display boundary.
                                let motion = async {
                                    desktop
                                        .notify_pointer_motion(
                                            &session,
                                            0.,
                                            32.,
                                            Default::default(),
                                        )
                                        .await?;
                                    tokio::time::sleep(Duration::from_millis(32)).await;
                                    for _ in 0..12 {
                                        desktop
                                            .notify_pointer_motion(
                                                &session,
                                                dx / 12.,
                                                (dy - 32.) / 12.,
                                                Default::default(),
                                            )
                                            .await?;
                                        tokio::time::sleep(Duration::from_millis(10)).await;
                                    }
                                    Ok::<_, anyhow::Error>(())
                                }
                                .await;
                                desktop
                                    .notify_pointer_button(
                                        &session,
                                        272,
                                        KeyState::Released,
                                        Default::default(),
                                    )
                                    .await?;
                                motion?;
                                println!("Window dragged");
                            }
                        }
                        Action::Return(dx, dy) if entered => {
                            entered = false;
                            desktop
                                .notify_pointer_motion(&session, dx, dy, Default::default())
                                .await?;
                        }
                        Action::Return(..) => {}
                    }
                    Ok::<_, anyhow::Error>(())
                };
                match tokio::time::timeout(Duration::from_secs(1), result).await {
                    Ok(Ok(())) => (),
                    _ if matches!(frame[0], 2 | 4) => {
                        bail!("Pointer action failed. Closing the grant.")
                    }
                    _ => {
                        enabled = false;
                        println!("Use desktop edge");
                    }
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
    fn only_known_local_actions() {
        assert_eq!(
            decode([1, 0, 0, 0, 0, 0, 0, 0], 100, 100).unwrap(),
            Action::Move(0., 0., true)
        );
        assert_eq!(
            decode([3, 255, 255, 255, 0, 0, 0, 4], 100, 100).unwrap(),
            Action::Return(-1., 4.)
        );
        assert!(decode([3, 0, 255, 255, 0, 0, 0, 4], 100, 100).is_err());
        assert!(decode([2, 0, 0, 1, 0, 0, 0, 0], 100, 100).is_err());
        assert!(decode([4; 8], 100, 100).is_err());
        assert_eq!(
            decode([4, 0, 1, 0, 0, 0, 0, 0], 100, 100).unwrap(),
            Action::Drag(256., 0.)
        );
    }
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

// One foreground run authorises one signalling socket. The page contains no
// credentials. Only the terminal ever displays the short-lived code.
use anyhow::{Context, Result, bail};
use axum::{
    Router,
    extract::{
        ConnectInfo, State, WebSocketUpgrade,
        ws::{Message, WebSocket},
    },
    http::{HeaderMap, StatusCode, header},
    response::{Html, IntoResponse, Response},
    routing::get,
};
use axum_server::tls_rustls::RustlsConfig;
use ring::{
    digest,
    rand::{SecureRandom, SystemRandom},
};
use std::{
    net::{SocketAddr, TcpListener},
    sync::{Arc, Mutex},
    time::Duration,
};
use tokio::{sync::oneshot, time::timeout};

pub struct Peer {
    pub ws: WebSocket,
    pub address: SocketAddr,
}

struct Challenge {
    code: String,
    remaining: u8,
    grant: Option<oneshot::Sender<Peer>>,
}

impl Challenge {
    fn redeem(&mut self, code: &str) -> Option<oneshot::Sender<Peer>> {
        if self.remaining == 0 {
            return None;
        }
        if code == self.code {
            return self.grant.take();
        }
        self.remaining -= 1;
        if self.remaining == 0 {
            self.grant.take();
        }
        None
    }
}

struct StateData {
    workspace: bool,
    control: bool,
    pattern: bool,
    host: String,
    origin: String,
    local: bool,
    challenge: Mutex<Challenge>,
}

async fn upgrade(
    State(state): State<Arc<StateData>>,
    ConnectInfo(address): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Response {
    let allowed = match address {
        SocketAddr::V4(a) if state.local => a.ip().is_loopback(),
        SocketAddr::V4(a) => a.ip().is_private(),
        _ => false,
    };
    if !allowed
        || headers
            .get(header::HOST)
            .is_none_or(|v| v != state.host.as_str())
        || headers
            .get(header::ORIGIN)
            .is_none_or(|v| v != state.origin.as_str())
    {
        return StatusCode::FORBIDDEN.into_response();
    }
    ws.max_frame_size(65536)
        .max_message_size(65536)
        .on_upgrade(move |mut ws| async move {
            let Ok(Some(Ok(Message::Text(code)))) =
                timeout(Duration::from_secs(5), ws.recv()).await
            else {
                return;
            };
            let grant = state.challenge.lock().unwrap().redeem(&code);
            if let Some(grant) = grant {
                let _ = grant.send(Peer { ws, address });
            } else {
                let _ = ws.send(Message::Text("denied".into())).await;
            }
        })
}

async fn page(State(state): State<Arc<StateData>>) -> impl IntoResponse {
    let source = if state.pattern { "pattern" } else { "desktop" };
    (
        [
            (header::CACHE_CONTROL, "no-store"),
            (
                header::CONTENT_SECURITY_POLICY,
                "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; media-src 'self' blob:; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
            ),
            (header::REFERRER_POLICY, "no-referrer"),
        ],
        Html(
            include_str!("viewer.html")
                .replace("SOURCE_KIND", source)
                .replace(
                    "<!--CONTROL-->",
                    if state.control {
                        r#"<script defer src="control.js"></script>"#
                    } else {
                        ""
                    },
                )
                .replace(
                    "<!--VOICE-->",
                    if state.workspace && !state.pattern {
                        r#"<script type="module" src="jarvis.js"></script>"#
                    } else {
                        ""
                    },
                )
                .replace(
                    "VIEW_MODE",
                    if state.workspace { "workspace" } else { "flat" },
                ),
        ),
    )
}

async fn certificate(addr: SocketAddr) -> Result<RustlsConfig> {
    let identity = rcgen::generate_simple_self_signed(vec![addr.ip().to_string()])?;
    let der = identity.cert.der().to_vec();
    let fingerprint = digest::digest(&digest::SHA256, &der)
        .as_ref()
        .iter()
        .map(|b| format!("{b:02X}"))
        .collect::<Vec<_>>()
        .join(":");
    println!("Verify the browser certificate before pairing. SHA-256 {fingerprint}");
    Ok(RustlsConfig::from_der(vec![der], identity.signing_key.serialize_der()).await?)
}

fn asset(content_type: &'static str, body: &'static str) -> impl IntoResponse {
    (
        [
            (header::CONTENT_TYPE, content_type),
            (header::CACHE_CONTROL, "no-store"),
        ],
        body,
    )
}

// Open the local viewer only for mirror and preview. The code stays
// in the initiating terminal, out of browser history and process arguments.
fn open_viewer(url: String) {
    use std::process::{Command, Stdio};
    std::thread::spawn(move || {
        let mut browser = Command::new("flatpak");
        browser.args(["run", "org.chromium.Chromium", "--new-window", &url]);
        if !browser
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success())
        {
            let _ = Command::new("xdg-open").arg(url).status();
        }
    });
}

pub async fn accept(
    listener: TcpListener,
    pattern: bool,
    control: bool,
    launch_viewer: bool,
) -> Result<Peer> {
    let addr = listener.local_addr()?;
    let local = addr.ip().is_loopback();
    let tls = if local {
        None
    } else {
        Some(certificate(addr).await?)
    };
    let scheme = if local { "http" } else { "https" };
    let host = if addr.port() == if local { 80 } else { 443 } {
        addr.ip().to_string()
    } else {
        addr.to_string()
    };
    let origin = format!("{scheme}://{host}");
    let mut bytes = [0u8; 8];
    SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| anyhow::anyhow!("System RNG unavailable"))?;
    let code = format!("{:08}", u64::from_be_bytes(bytes) % 100_000_000);
    let (tx, rx) = oneshot::channel();
    let workspace = local && launch_viewer;
    let state = StateData {
        workspace,
        control,
        pattern,
        host,
        origin: origin.clone(),
        local,
        challenge: Mutex::new(Challenge {
            code: code.clone(),
            remaining: 5,
            grant: Some(tx),
        }),
    };
    let mut router = Router::new();
    if control {
        router = router.route(
            "/control.js",
            get(async || asset("text/javascript", include_str!("control.js"))),
        );
    }
    if workspace {
        router = router.route("/workspace/{*asset}", get(crate::workspace::serve));
    }
    if workspace && !pattern {
        router = router.route(
            "/jarvis.js",
            get(async || {
                asset(
                    "text/javascript",
                    concat!(include_str!("voice.mjs"), "\n", include_str!("jarvis.js")),
                )
            }),
        );
    }
    let service = router
        .route("/", get(page))
        .route(
            "/viewer.css",
            get(async || asset("text/css", include_str!("viewer.css"))),
        )
        .route(
            "/viewer.js",
            get(async || asset("text/javascript", include_str!("viewer.js"))),
        )
        .route(
            "/lake.js",
            get(async || asset("text/javascript", include_str!("lake.js"))),
        )
        .route("/session", get(upgrade))
        .with_state(Arc::new(state))
        .into_make_service_with_connect_info::<SocketAddr>();
    listener.set_nonblocking(true)?;
    let serve = async move {
        match tls {
            Some(config) => {
                axum_server::from_tcp_rustls(listener, config)?
                    .serve(service)
                    .await
            }
            None => axum_server::from_tcp(listener)?.serve(service).await,
        }
    };
    println!("Viewer {origin}/\nPairing code {code} · expires in 120s · Ctrl+C to stop");
    if launch_viewer && local {
        open_viewer(format!("{origin}/"));
    }
    let mut peer = tokio::select! {
        done=serve=>{done?;bail!("Listener stopped")},
        result=timeout(Duration::from_secs(120),rx)=>result.context("Pairing expired")?.context("Too many incorrect codes")?,
    };
    println!(
        "Paired viewer {} · {}",
        peer.address.ip(),
        if control {
            "requesting desktop control · check the viewer IP before granting access"
        } else {
            "view only"
        }
    );
    peer.ws.send(Message::Text("paired".into())).await?;
    Ok(peer)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn code_is_single_use_and_locks_out() {
        for success in [true, false] {
            let (tx, _rx) = oneshot::channel();
            let mut c = Challenge {
                code: "00001234".into(),
                remaining: 5,
                grant: Some(tx),
            };
            for _ in 0..if success { 4 } else { 5 } {
                assert!(c.redeem("00001235").is_none());
            }
            assert_eq!(c.redeem("00001234").is_some(), success);
            assert!(c.redeem("00001234").is_none());
        }
    }
}

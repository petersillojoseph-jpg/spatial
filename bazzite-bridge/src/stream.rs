use crate::{
    Options, capture,
    media::{self, Encoder, Feed, Source},
    pairing,
};
use anyhow::{Context, Result, bail, ensure};
use axum::extract::ws::{Message, WebSocket};
use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering::Relaxed},
};
use std::{
    net::{IpAddr, TcpListener},
    time::{Duration, Instant},
};
use str0m::{
    Candidate, Event, IceConnectionState, Input, Output, Rtc, RtcConfig,
    change::SdpOffer,
    media::{Direction, MediaTime},
    net::{Protocol, Receive},
};
use tokio::{
    net::UdpSocket,
    sync::{mpsc, oneshot},
    time::{sleep_until, timeout},
};

async fn negotiate(options: &Options) -> Result<(pairing::Peer, Rtc, UdpSocket)> {
    let listener = TcpListener::bind(options.bind).context("Cannot bind viewer on this address")?;
    let addr = listener.local_addr()?;
    let socket = UdpSocket::bind(addr)
        .await
        .context("UDP port unavailable")?;
    let mut peer = pairing::accept(
        listener,
        options.pattern,
        options.control,
        matches!(
            options.command,
            crate::Command::Mirror | crate::Command::Preview
        ),
    )
    .await?;
    let Some(Ok(Message::Text(sdp))) = timeout(Duration::from_secs(10), peer.ws.recv()).await?
    else {
        bail!("Viewer left before negotiation")
    };
    let offer =
        SdpOffer::from_sdp_string(&sdp).map_err(|_| anyhow::anyhow!("Invalid viewer offer"))?;
    let [line] = offer.media_lines.as_slice() else {
        bail!("Expected one video track")
    };
    ensure!(
        line.typ.to_string() == "video"
            && !line.disabled
            && line.direction() == Direction::RecvOnly,
        "Expected a view-only video offer"
    );
    str0m::crypto::from_feature_flags().install_process_default();
    let mut rtc = RtcConfig::new()
        .set_ice_lite(true)
        .clear_codecs()
        .enable_h264(true)
        .set_fingerprint_verification(true)
        .build(Instant::now());
    rtc.add_local_candidate(Candidate::host(addr, "udp")?)
        .context("Invalid host candidate")?;
    let answer = rtc.sdp_api().accept_offer(offer)?;
    peer.ws
        .send(Message::Text(answer.to_sdp_string().into()))
        .await?;

    Ok((peer, rtc, socket))
}

pub(crate) async fn monitor(ws: &mut WebSocket, local_voice: bool) -> Result<()> {
    let mut voice = crate::voice::Session::default();
    let (events, mut replies) = mpsc::channel::<serde_json::Value>(4);
    let mut ping = tokio::time::interval(Duration::from_secs(2));
    let mut last_pong = Instant::now();
    loop {
        tokio::select! {
            _=ping.tick()=>{
                if last_pong.elapsed()>=Duration::from_secs(6) { break }
                ws.send(Message::Ping(Default::default())).await?;
            }
            Some(reply)=replies.recv()=>ws.send(Message::Text(reply.to_string().into())).await?,
            message=ws.recv()=>match message {
                Some(Ok(Message::Pong(_)))=>last_pong=Instant::now(),
                Some(Ok(Message::Text(text))) if local_voice=>{
                    if let Some(request)=crate::voice::parse(&text) {voice.handle(request,&events);}
                }
                _=>break
            },
        }
    }
    println!("Viewer disconnected.");
    Ok(())
}

pub async fn run(options: Options, encoder: Encoder) -> Result<()> {
    let (mut peer, rtc, socket) = tokio::select! {
        _=crate::stop()=>return Ok(()),
        result=negotiate(&options)=>result?,
    };
    let (ready, connected) = oneshot::channel();
    let (tx, frames) = mpsc::channel(2);
    let request = Arc::new(AtomicBool::new(false));
    let feed = Feed {
        frames: tx,
        controlled: options.control || options.command == crate::Command::Extend,
        keyframe: request.clone(),
    };
    let seconds = options.seconds;
    let (controller, viewer) = if options.control {
        (Some(&mut peer.ws), None)
    } else {
        (None, Some(&mut peer.ws))
    };
    let network = async {
        tokio::select! {
            result=async {
                if let Some(ws) = viewer {
                    monitor(ws,options.command==crate::Command::Mirror && peer.address.ip().is_loopback()).await
                } else {std::future::pending().await}
            }=>result,
            result=pump(rtc,socket,peer.address.ip(),ready,frames,request)=>result,
            _=tokio::time::sleep(Duration::from_secs(u64::from(seconds)+120)), if seconds > 0 =>bail!("Session expired"),
        }
    };
    tokio::pin!(network);
    tokio::select! {
        _=crate::stop()=>return Ok(()),
        result=&mut network=>return result,
        result=timeout(Duration::from_secs(15),connected)=>result.context("WebRTC timed out. Check UDP connectivity and browser H.264 support.")??,
    }
    println!("WebRTC connected · encrypted H.264 · Ctrl+C to stop");
    // Poll the transport inside the grant lifetime so both a network loss
    // and a local revocation go through the same portal cleanup.
    if let Some(ws) = controller {
        crate::control::share(ws, encoder, seconds, feed, network).await
    } else if options.command == crate::Command::Extend {
        crate::extend::share(encoder, feed, network).await
    } else if options.pattern {
        let source = Source::Pattern {
            frames: seconds * 60,
        };
        tokio::select! {
            _=crate::stop()=>Ok(()),
            result=network=>result,
            result=media::run(source,encoder,seconds,Some(feed))=>result,
        }
    } else {
        capture(encoder, seconds, Some(feed), network).await
    }
}

async fn pump(
    mut rtc: Rtc,
    socket: UdpSocket,
    peer: IpAddr,
    ready: oneshot::Sender<()>,
    mut frames: mpsc::Receiver<gst::Buffer>,
    request: Arc<AtomicBool>,
) -> Result<()> {
    let local = socket.local_addr()?;
    let mut packet = [0u8; 4096];
    let mut ready = Some(ready);
    let mut connected = false;
    let mut track = None;
    let mut first = None;
    let mut last_request = Instant::now();
    while rtc.is_alive() {
        // Drain all pending outputs after each input, including frame writes.
        let deadline = match rtc.poll_output()? {
            Output::Timeout(t) => t,
            Output::Transmit(tx) => {
                if tx.destination.ip() == peer {
                    socket.send_to(&tx.contents, tx.destination).await?;
                }
                continue;
            }
            Output::Event(event) => {
                match event {
                    Event::Connected => connected = true,
                    Event::MediaAdded(m) => {
                        let writer = rtc.writer(m.mid).context("No video writer")?;
                        let codec = writer
                            .payload_params()
                            .find(|p| p.spec().format.packetization_mode == Some(1))
                            .context("Browser needs H.264 packetization mode 1")?;
                        track = Some((m.mid, codec.pt()));
                    }
                    Event::IceConnectionStateChange(IceConnectionState::Disconnected) => break,
                    Event::KeyframeRequest(_)
                        if last_request.elapsed() > Duration::from_millis(250) =>
                    {
                        request.store(true, Relaxed);
                        last_request = Instant::now();
                    }
                    _ => {}
                }
                if connected
                    && track.is_some()
                    && let Some(tx) = ready.take()
                {
                    let _ = tx.send(());
                }
                continue;
            }
        };
        tokio::select! {
            _=sleep_until(deadline.into())=>rtc.handle_input(Input::Timeout(Instant::now()))?,
            received=socket.recv_from(&mut packet)=>{
                let (n,source)=received?;
                if source.ip()!=peer || n==0 || n==packet.len() {continue}
                let Ok(contents)=packet[..n].try_into() else {continue};
                let rx=Receive{proto:Protocol::Udp,source,destination:local,contents};
                let input=Input::Receive(Instant::now(),rx);
                if rtc.accepts(&input) {rtc.handle_input(input)?;}
            }
            frame=frames.recv()=>{
                let Some(frame)=frame else {break};
                let (mid,pt)=track.context("No negotiated H.264 track")?;
                let pts=frame.pts().context("Missing video timestamp")?.useconds();
                let elapsed=pts.saturating_sub(*first.get_or_insert(pts));
                let data=frame.map_readable()?;
                rtc.writer(mid).context("Video track closed")?.write(pt,Instant::now(),MediaTime::from_micros(elapsed),data.as_slice())?;
            }
        }
    }
    println!("Media connection closed.");
    Ok(())
}

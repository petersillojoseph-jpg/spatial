use anyhow::{Context, Result, bail, ensure};
use futures_util::StreamExt;
use gst::prelude::*;
use std::os::fd::{AsRawFd, BorrowedFd};
use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering::Relaxed},
};
use std::time::{Duration, Instant};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Encoder {
    Nvenc,
    Vaapi,
}

impl Encoder {
    pub fn name(self) -> &'static str {
        match self {
            Self::Nvenc => "NVENC",
            Self::Vaapi => "VA-API",
        }
    }

    fn element(self) -> &'static str {
        match self {
            Self::Nvenc => {
                "nvh264enc preset=p2 tune=ultra-low-latency zerolatency=true bframes=0 rc-mode=cbr gop-size=60 bitrate=18000"
            }
            Self::Vaapi => {
                "vah264enc cabac=false dct8x8=false rate-control=cbr b-frames=0 key-int-max=60 bitrate=18000"
            }
        }
    }
}

pub enum Source<'a> {
    Pattern {
        frames: u32,
    },
    Portal {
        fd: BorrowedFd<'a>,
        node: u32,
        serial: Option<u64>,
        extended: bool,
    },
}

// No strings from the command line, D-Bus or window titles enter the pipeline.
fn description(source: Source<'_>, encoder: Encoder, streaming: bool) -> String {
    let (input, output) = match source {
        Source::Pattern { frames } => (
            format!(
                "videotestsrc is-live=true pattern=ball num-buffers={frames} ! video/x-raw,format=BGRA,width=1920,height=1080,framerate=60/1"
            ),
            "avdec_h264 max-threads=2 ! identity name=decoded silent=true !",
        ),
        Source::Portal {
            fd,
            node,
            serial,
            extended,
        } => {
            // A GNOME virtual output gets its dimensions from the consumer.
            let caps = if extended {
                ",width=1920,height=1080"
            } else {
                ""
            };
            // A portal node ID is not a PipeWire object serial. Older portals
            // only supply the numeric node ID accepted by the path property.
            let target = match serial {
                Some(id) => format!("target-object={id}"),
                None => format!("path={node}"),
            };
            (
                format!(
                    "pipewiresrc fd={} {target} do-timestamp=true ! video/x-raw{caps}",
                    fd.as_raw_fd()
                ),
                "",
            )
        }
    };
    let output = if streaming { "" } else { output };
    format!(
        "{input} ! identity name=input silent=true !
        queue max-size-buffers=2 max-size-time=0 max-size-bytes=0 leaky=downstream !
        videorate max-rate=60 drop-only=true !
        videoconvertscale add-borders=true !
        video/x-raw,format=NV12,width=1920,height=1080,pixel-aspect-ratio=1/1,colorimetry=bt709 !
        {} ! video/x-h264,profile=constrained-baseline ! h264parse config-interval=-1 !
        video/x-h264,stream-format=byte-stream,alignment=au !
        identity name=encoded silent=true ! {output} fakesink sync=false enable-last-sample=false",
        encoder.element()
    )
}

// Always release the PipeWire reader before the portal FD is dropped, including
// when a signal, revocation or timeout cancels the async future.
struct Running(gst::Pipeline);
impl Drop for Running {
    fn drop(&mut self) {
        let _ = self.0.set_state(gst::State::Null);
    }
}

fn counts(element: &gst::Element) -> Result<(u64, u64)> {
    let stats = element.property::<gst::Structure>("stats");
    Ok((stats.get("num-buffers")?, stats.get("num-bytes")?))
}

fn caps(element: &gst::Element) -> Result<gst::Caps> {
    element
        .static_pad("src")
        .and_then(|p| p.current_caps())
        .context("No negotiated video format")
}

pub struct Feed {
    pub frames: tokio::sync::mpsc::Sender<gst::Buffer>,
    pub keyframe: Arc<AtomicBool>,
    pub controlled: bool,
}

fn attach(encoded: &gst::Element, feed: Feed) -> Result<()> {
    let pad = encoded
        .static_pad("src")
        .context("No encoded video output")?;
    let wait_for_idr = AtomicBool::new(true);
    // Never block PipeWire on the network. If we lose a reference frame,
    // discard dependent frames until the next keyframe with fresh headers.
    pad.add_probe(gst::PadProbeType::BUFFER, move |pad, info| {
        if let Some(buffer) = info.buffer() {
            let delta = buffer.flags().contains(gst::BufferFlags::DELTA_UNIT);
            let mut request = feed.keyframe.swap(false, Relaxed);
            if !wait_for_idr.load(Relaxed) || !delta {
                let dropped = feed.frames.try_send(buffer.clone()).is_err();
                wait_for_idr.store(dropped, Relaxed);
                request |= dropped;
            }
            if request {
                let event = gst::Structure::builder("GstForceKeyUnit")
                    .field("all-headers", true)
                    .field("count", 0u32)
                    .build();
                pad.send_event(gst::event::CustomUpstream::new(event));
            }
        }
        gst::PadProbeReturn::Ok
    })
    .context("Could not attach frame sender")?;
    Ok(())
}

pub async fn run(
    source: Source<'_>,
    encoder: Encoder,
    seconds: u32,
    feed: Option<Feed>,
) -> Result<()> {
    let synthetic = matches!(source, Source::Pattern { .. });
    let pipeline = Running(
        gst::parse::launch(&description(source, encoder, feed.is_some()))?
            .downcast::<gst::Pipeline>()
            .map_err(|_| anyhow::anyhow!("Missing GStreamer pipeline"))?,
    );
    let input = pipeline
        .0
        .by_name("input")
        .context("Missing capture counter")?;
    let encoded = pipeline
        .0
        .by_name("encoded")
        .context("Missing encoder counter")?;
    let controlled = feed.as_ref().is_some_and(|f| f.controlled);
    if let Some(feed) = feed {
        attach(&encoded, feed)?;
    }
    let decoded = pipeline.0.by_name("decoded");
    let bus = pipeline.0.bus().context("Missing media bus")?;
    let mut messages = bus.stream_filtered(&[gst::MessageType::Eos, gst::MessageType::Error]);
    let started = Instant::now();
    pipeline.0.set_state(gst::State::Playing)?;
    let mut tick = tokio::time::interval(Duration::from_millis(20));
    tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let mut first = None;
    let mut last_report = started;
    let mut last_count = 0;
    let mut last_bytes = 0;
    let mut last_caps = None;
    let mut revision = 0;
    loop {
        tokio::select! {
            message = messages.next() => {
                let message = message.context("Media bus closed")?;
                match message.view() {
                    gst::MessageView::Error(e) => bail!("Media pipeline failed: {}", e.error()),
                    gst::MessageView::Eos(_) if synthetic => break,
                    gst::MessageView::Eos(_) => bail!("Capture source closed"),
                    _ => continue,
                }
            }
            _ = tick.tick() => {}
        }

        let (frames, bytes) = counts(&encoded)?;
        let now = Instant::now();
        if frames == 0 {
            ensure!(
                started.elapsed() < Duration::from_secs(6),
                "No encoded frame within six seconds"
            );
            continue;
        }
        if first.is_none() {
            first = Some(now);
            last_report = now;
            last_count = frames;
            last_bytes = bytes;
            let codec = caps(&encoded)?;
            let format = codec.structure(0).context("Missing H.264 caps")?;
            println!(
                "First observed H.264 output at {} ms · {} · 1920x1080 · {} profile",
                started.elapsed().as_millis(),
                encoder.name(),
                format.get::<&str>("profile").unwrap_or("unspecified")
            );
        }
        let current = caps(&input)?;
        if last_caps.as_ref() != Some(&current) {
            let raw = current.structure(0).context("Missing source format")?;
            ensure!(
                !controlled || revision == 0,
                "Display changed. Reconnect to refresh pointer mapping."
            );
            revision += 1;
            println!(
                "Source 1 · revision {revision} · {}x{} {}",
                raw.get::<i32>("width")?,
                raw.get::<i32>("height")?,
                raw.get::<&str>("format")?
            );
            last_caps = Some(current);
        }
        let elapsed = (now - last_report).as_secs_f64();
        if elapsed >= 1.0 {
            println!(
                "{:.1} fps · {:.2} Mbit/s · {frames} frames",
                (frames - last_count) as f64 / elapsed,
                (bytes - last_bytes) as f64 * 8.0 / elapsed / 1e6
            );
            (last_count, last_bytes, last_report) = (frames, bytes, now);
        }
        if seconds != 0
            && !synthetic
            && first.is_some_and(|t| t.elapsed().as_secs() >= u64::from(seconds))
        {
            break;
        }
        ensure!(
            seconds == 0 || started.elapsed().as_secs() < u64::from(seconds) + 10,
            "Media pipeline timed out"
        );
    }
    let (frames, bytes) = counts(&encoded)?;
    ensure!(frames > 0 && bytes > 0, "Empty H.264 stream");
    println!(
        "{} source frames · {frames} encoded · {bytes} H.264 bytes",
        counts(&input)?.0
    );
    if let Some(decoder) = decoded {
        let verified = counts(&decoder)?.0;
        ensure!(verified == frames, "Decoded {verified} of {frames} frames");
        println!("{verified} frames decoded locally");
    }
    Ok(())
}

// Probe with real video, since an installed plugin can fail at device creation.
pub async fn choose(preference: Option<Encoder>, seconds: u32) -> Result<Encoder> {
    for encoder in [Encoder::Nvenc, Encoder::Vaapi] {
        if preference.is_some_and(|wanted| wanted != encoder) {
            continue;
        }
        let frames = seconds * 60;
        println!("Testing {} with synthetic video…", encoder.name());
        match run(Source::Pattern { frames }, encoder, seconds, None).await {
            Ok(()) => return Ok(encoder),
            Err(e) => eprintln!("{} unavailable: {e:#}", encoder.name()),
        }
    }
    bail!(
        "No selected H.264 hardware path passed. Check GStreamer plugins, drivers and avdec_h264."
    )
}

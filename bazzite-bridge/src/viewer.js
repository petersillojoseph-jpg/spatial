'use strict';
const $ = selector => document.querySelector(selector);
const form = $('form'), code = $('#code'), pad = $('#pad'), video = $('video');
const player = $('#player'), lobby = $('#lobby'), stats = $('#stats');
const pattern = document.documentElement.dataset.source === 'pattern';
const text = (id, value) => { document.getElementById(id).textContent = value; };
const source = pattern ? 'Test pattern' : 'Laptop';
text('source', source);
$('#live span').textContent = pattern ? 'Preview' : 'Live';
$('#disconnect').ariaLabel = 'Disconnect';
$('#help').onclick = () => $('#pairHelp').showModal();
$('#closeHelp').onclick = () => $('#pairHelp').close();

const slots = Array.from({length:8}, () => $('#digits span').appendChild(document.createElement('b')));
function renderCode() {
  code.value = code.value.replace(/[^0-9]/g,'');
  const cursor = code.selectionStart ?? code.value.length;
  slots.forEach((slot,i) => {
    slot.classList.toggle('current', cursor === i);
    slot.classList.toggle('filled', i < code.value.length);
    slot.textContent = i < code.value.length ? '•' : '–';
  });
}
code.oninput = () => { text('error',''); renderCode(); };
code.onselect = code.onkeyup = code.onclick = renderCode;
code.onpaste = e => {
  const digits = e.clipboardData.getData('text').replace(/[\s-]/g,'');
  if (/^\d{8}$/.test(digits)) {
    e.preventDefault();
    code.value = digits;
    code.oninput();
  }
};
renderCode();
if (matchMedia('(pointer:fine)').matches) code.focus();

$('#keypad').onclick = () => {
  pad.hidden = !pad.hidden;
  $('#digits').classList.toggle('padded', !pad.hidden);
  $('#keypad').ariaExpanded = String(!pad.hidden);
  $('#keypad span').textContent = pad.hidden ? 'Show keypad' : 'Hide keypad';
  code.inputMode = pad.hidden ? 'numeric' : 'none';
  if (pad.hidden) code.focus();
  else pad.firstChild.focus();
};
for (const label of ['1','2','3','4','5','6','7','8','9','Clear','0','Delete']) {
  const key = document.createElement('button');
  key.type = 'button';
  key.textContent = label;
  key.onclick = () => {
    if (label === 'Clear') code.value = '';
    else if (label === 'Delete') code.value = code.value.slice(0,-1);
    else if (code.value.length < 8) code.value += label;
    code.oninput();
  };
  pad.append(key);
}

let ws, pc, pairedAt, statsTimer, idleTimer, noticeTimer, previous;
function message(title, description) {
  text('title', title);
  text('instruction', description);
}
function end(title, description) {
  window.remoteInput?.stop();
  window.jarvisVoice?.end();
  clearInterval(statsTimer);
  clearTimeout(idleTimer);
  clearTimeout(noticeTimer);
  if (ws) {
    ws.onclose = ws.onmessage = ws.onopen = null;
    ws.close();
    ws = null;
  }
  if (pc) {
    pc.onconnectionstatechange = pc.ontrack = null;
    pc.close();
    pc = null;
  }
  $('#help').hidden = false;
  code.value = '';
  renderCode();
  releaseRoom();
  video.srcObject = null;
  video.hidden = player.hidden = stats.hidden = form.hidden = true;
  $('#cancel').hidden = $('#resume').hidden = true;
  lobby.hidden = $('#lake').hidden = $('#restart').hidden = false;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  message(title, description);
  $('#title').focus();
}

function disconnect() {
  end('Disconnected', 'Start a fresh session on the laptop to pair again.');
}
$('#disconnect').onclick = $('#cancel').onclick = disconnect;
addEventListener('pagehide', disconnect);
$('#restart').onclick = async () => {
  // A consumed code is never replayed. Re-read the page only if the host
  // is listening at this same origin with a new challenge.
  try {
    const response = await fetch('/', {cache:'no-store',signal:AbortSignal.timeout(4000)});
    if (response.ok) return location.reload();
  } catch {}
  message('No new session here', 'Start the bridge again and open the new address printed on the laptop.');
};

function codecs() {
  return window.RTCRtpReceiver?.getCapabilities?.('video')?.codecs.filter(c =>
    c.mimeType.toLowerCase() === 'video/h264' && /packetization-mode=1/.test(c.sdpFmtpLine)
    && /profile-level-id=42e0/i.test(c.sdpFmtpLine)) || [];
}
function play() {
  $('#resume').hidden = true;
  video.play().catch(() => {
    if (!pc) return;
    message('Ready to play', 'Select Play video to allow playback in this browser.');
    $('#resume').hidden = false;
  });
}
$('#resume').onclick = play;

function firstFrame() {
  if (pc) text('first', Math.round(performance.now() - pairedAt) + ' ms');
}

async function offer() {
  const connection = pc = new RTCPeerConnection({iceServers:[]});
  const rx = connection.addTransceiver('video',{direction:'recvonly'});
  rx.setCodecPreferences(codecs());
  connection.ontrack = event => {
    video.srcObject = new MediaStream([event.track]);
    event.track.onended = () => { if (pc === connection) disconnect(); };
    video.hidden = false;
    video.requestVideoFrameCallback?.(firstFrame);
    play();
  };
  connection.onconnectionstatechange = () => {
    if (['disconnected','failed','closed'].includes(connection.connectionState)) {
      end('Connection lost','Check the local network, then start a new session on the laptop.');
    } else if (connection.connectionState === 'connected' && player.hidden && $('#resume').hidden) {
      if (pattern) message('Starting preview','Waiting for the first test frame.');
      else if (window.remoteInput) message('Approve on your PC', 'Verify the viewer address, then share one monitor and allow keyboard and pointer access in GNOME.');
      else message('Choose a screen','Select a monitor or window on your laptop. Share a single window to avoid a repeating mirror.');
    }
  };
  await connection.setLocalDescription(await connection.createOffer());
  if (connection === pc) ws.send(connection.localDescription.sdp);
}

form.onsubmit = event => {
  event.preventDefault();
  if (ws || $('#connect').disabled) return;
  if (!window.RTCPeerConnection || !window.RTCRtpTransceiver?.prototype.setCodecPreferences || !codecs().length) {
    text('error','This browser needs WebRTC with H.264. Try Chromium on the laptop.');
    return;
  }
  if ($('#pairHelp').open) $('#pairHelp').close();
  $('#help').hidden = true;
  const socket = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/session');
  $('#connect').disabled = code.disabled = true;
  pad.inert = true;
  text('error','');
  socket.onopen = () => {
    socket.send(code.value);
    code.value = '';
    renderCode();
  };
  socket.onclose = () => {
    if (!pc) end('Pairing unavailable','The code may have expired. Start a new session on the laptop.');
    else if (player.hidden) end('No video received','Check the laptop for a cancelled share or connection error.');
    else end('Session ended','Start a new session on the laptop to resume viewing.');
  };
  socket.onmessage = async ({data}) => {
    try {
      if (data.startsWith('{')) {
        const event = JSON.parse(data);
        window.remoteInput?.receive(event);
        window.jarvisVoice?.receive(event);
        return;
      }
      if (data === 'denied') {
        $('#help').hidden = false;
        socket.onclose = null;
        socket.close();
        ws = null;
        $('#connect').disabled = code.disabled = pad.inert = false;
        text('error','Incorrect code. Check the laptop and try again.');
        if (pad.hidden) code.focus();
        else pad.firstChild.focus();
      } else if (data === 'paired') {
        pairedAt = performance.now();
        form.hidden = true;
        $('#cancel').hidden = false;
        message('Connecting…','Setting up encrypted video.');
        await offer();
      } else await pc.setRemoteDescription({type:'answer',sdp:data});
    } catch {
      if (socket === ws) end('Video unavailable','Check H.264 support and UDP connectivity, then start a fresh session.');
    }
  };
};

video.onplaying = () => {
  if (!pc || !player.hidden) return;
  player.hidden = false;
  if (workspace) spatial(true);
  lobby.hidden = $('#lake').hidden = true;
  if (!video.requestVideoFrameCallback) firstFrame();
  updateStats();
  statsTimer = setInterval(updateStats,1000);
};

const ms = seconds => Number.isFinite(seconds) ? (1000*seconds).toFixed(1) + ' ms' : '—';
async function updateStats() {
  const connection = pc;
  if (!connection) return;
  const report = await connection.getStats().catch(() => null);
  if (!report || connection !== pc) return;
  const entries = [...report.values()];
  const rx = entries.find(s => s.type === 'inbound-rtp' && s.kind === 'video');
  if (!rx) return;
  const pairId = report.get(rx.transportId)?.selectedCandidatePairId;
  const pair = report.get(pairId) || entries.find(s => s.type === 'candidate-pair' && s.nominated);
  const total = rx.packetsReceived + Math.max(0, rx.packetsLost);
  const fps = rx.framesPerSecond;
  text('quality', video.videoHeight + 'p' + (fps ? ' · ' + fps + ' fps' : ''));
  text('resolution', video.videoWidth + ' × ' + video.videoHeight + ' · H.264');
  text('rtt',ms(pair?.currentRoundTripTime));
  text('jitter',ms(rx.jitter));
  text('loss',total ? (100*Math.max(0,rx.packetsLost)/total).toFixed(2) + '%' : '—');
  text('drops',rx.framesDropped ?? '—');
  text('decode',ms(rx.totalDecodeTime / rx.framesDecoded));
  if (previous && rx.timestamp > previous.timestamp) {
    const bits = 8*(rx.bytesReceived - previous.bytesReceived);
    text('bitrate',(bits/(rx.timestamp-previous.timestamp)/1000).toFixed(2) + ' Mbit/s');
  }
  previous = rx;
}

function notice(value) {
  clearTimeout(noticeTimer);
  text('notice',value);
  $('#notice').hidden = false;
  noticeTimer = setTimeout(() => { $('#notice').hidden = true; },2400);
}
function describe(button,label) {
  button.title = label;
  button.setAttribute('aria-label',label);
}
$('#fit').onclick = () => {
  const crop = video.classList.toggle('fill');
  $('#fit').ariaPressed = String(crop);
  describe($('#fit'),crop ? 'Fit whole screen' : 'Fill screen');
  notice(crop ? 'Fill · Edges may be cropped' : 'Fit · Whole screen visible');
};
$('#details').onclick = () => {
  stats.hidden = !stats.hidden;
  $('#details').ariaExpanded = String(!stats.hidden);
  wake();
};
function wake() {
  player.classList.remove('idle');
  clearTimeout(idleTimer);
  if (document.fullscreenElement && stats.hidden && $('#call').hidden) {
    idleTimer = setTimeout(() => player.classList.add('idle'),3000);
  }
}
for (const event of ['pointermove','pointerdown','focusin']) player.addEventListener(event,wake);
$('#expand').hidden = !document.fullscreenEnabled;
$('#expand').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await player.requestFullscreen();
  } catch { notice('Fullscreen unavailable in this browser'); }
};
document.onfullscreenchange = () => {
  const full = Boolean(document.fullscreenElement);
  describe($('#expand'), full ? 'Exit fullscreen' : 'Enter fullscreen');
  $('#expand path').setAttribute('d',full ?
    'M3 9h6V3m6 0v6h6m0 6h-6v6M9 21v-6H3' :
    'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6');
  wake();
};
function viewerKey(e) {
  if (player.hidden || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
  wake();
  if ($('#voiceConsent').open) return;
  if (e.key.toLowerCase()==='j' && e.currentTarget === document) window.jarvisVoice?.toggle();
  if (e.key.toLowerCase()==='f') $('#expand').click();
  if (e.key.toLowerCase()==='i' || (e.key==='Escape' && !stats.hidden)) $('#details').click();
}
document.addEventListener('keydown',viewerKey);

// Load all dependencies while the one-shot pairing listener is still open.
// The simulator receives only the already paired video element. It never
// opens a second network connection or acquires a screen grant.
let roomFrame, workspace, roomTimer;
const roomButton = $('#room');
function spatial(enabled) {
  if (!workspace) return;
  window.jarvisVoice?.show(enabled);
  $('#stage').classList.toggle('spatial',enabled);
  roomFrame.hidden = !enabled;
  roomButton.ariaPressed = String(enabled);
  $('#tools').hidden = $('#center').hidden = !enabled;
  $('#fit').hidden = enabled;
  if (enabled) {
    workspace.start(video);
    notice('Drag to move · Shift-drag to resize · Scroll for depth');
  } else {
    workspace.stop();
    $('#notice').hidden = true;
  }
}
function releaseRoom() {
  clearTimeout(roomTimer);
  if (workspace && !roomFrame.hidden) workspace.stop();
  roomFrame?.remove();
  workspace = roomFrame = null;
}
function flatFallback() {
  if (!roomFrame) return;
  spatial(false);
  releaseRoom();
  roomButton.hidden = false;
  roomButton.disabled = true;
  $('#connect').firstChild.textContent = 'Connect';
  roomButton.title = '3D unavailable';
  $('#connect').disabled = false;
  text('error','3D unavailable. You can still connect in flat view.');
  if (!player.hidden) notice('3D unavailable · Switched to flat video');
}
function prepareRoom() {
  roomFrame = document.createElement('iframe');
  roomFrame.title = '3D workspace simulator';
  roomFrame.hidden = true;
  roomFrame.allow = "microphone 'none'; camera 'none'";
  $('#connect').disabled = true;
  $('#connect').firstChild.textContent = 'Preparing workspace…';
  window.addEventListener('workspace-failed',flatFallback,{once:true});
  roomTimer = setTimeout(flatFallback,15000);
  window.addEventListener('workspace-ready', () => {
    if (!roomFrame?.contentWindow.workspace) return;
    clearTimeout(roomTimer);
    const child = roomFrame.contentWindow;
    workspace = child.workspace;
    child.document.querySelector('#view').addEventListener('webglcontextlost',flatFallback,{once:true});
    for (const type of ['pointerdown','pointermove','focusin']) child.addEventListener(type,wake);
    child.addEventListener('keydown', e => {
      if (!e.defaultPrevented && e.target.tagName === 'CANVAS') viewerKey(e);
    });
    roomButton.hidden = false;
    $('#connect').firstChild.textContent = 'Connect';
    $('#connect').disabled = false;
    text('error','');
  }, {once:true});
  roomFrame.src = '/workspace/index.html?mirror';
  $('#stage').append(roomFrame);
}
roomButton.onclick = () => spatial(roomFrame.hidden);
$('#center').onclick = () => workspace.center();
$('#tools').onclick = () => workspace.controls();
if (document.documentElement.dataset.view === 'workspace') prepareRoom();

// Loaded only by the loopback mirror. The simulator paints the meter but
// neither requests microphone access nor receives the audio stream.
const jarvis = document.querySelector('#jarvis');
const consent = document.querySelector('#voiceConsent');
const callBar = document.querySelector('#call');
const mic = document.querySelector('#mic');
const speaker = document.querySelector('#speaker');
let call, sequence = 0, muted = false, active = false, linked = false;
let speakingUntil = 0, processing = false;
const hud = {mode:0, label:'Start voice', energy:0, bands:[0,0,0], toggle, end:endCall};
function status(mode, label) {
  if (hud.mode === mode && hud.label === label) return;
  hud.mode = mode;
  hud.label = label;
  text('voiceState', active && muted ? 'Mic muted' : label + (active ? ' · Mic on' : ''));
  callBar.dataset.muted = String(muted);
}
function toggle() {
  if (player.hidden || !workspace || roomFrame.hidden) return;
  if (call) {
    wake();
    $('#hangup').focus();
  } else if (!consent.open) {
    consent.showModal();
    $('#cancelVoice').focus();
  }
}
function show(enabled) {
  if (!enabled) endCall();
  jarvis.hidden = !enabled;
  if (enabled && !linked) {
    workspace.bindVoice(hud);
    linked = true;
  }
}
function send(value) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(value));
}
function endCall(reason) {
  if (consent.open) consent.close();
  if (!call) return;
  const old = call;
  call = null;
  old.close();
  send({voice:'stop',id:sequence});
  active = muted = processing = false;
  speakingUntil = hud.energy = 0;
  hud.bands = [0,0,0];
  callBar.hidden = true;
  jarvis.hidden = false;
  mic.disabled = true;
  mic.textContent = 'Mute';
  speaker.ariaPressed = 'false';
  describe(speaker,'Silence playback');
  status(reason ? 8 : 0, reason ? 'Retry voice' : 'Start voice');
  if (reason) notice(reason);
  wake();
}
function updateStatus() {
  if (!active) return;
  if (muted) status(7,'Muted');
  else if (performance.now() < speakingUntil) status(5,'Speaking');
  else if (processing) status(4,'Processing');
  else status(3,'Listening');
}
function begin(event) {
  if (!event.isTrusted || call || !consent.open || player.hidden || !workspace || roomFrame.hidden) return;
  consent.close();
  const id = ++sequence;
  const failure = reason => {
    if (id === sequence && call) endCall(reason);
  };
  try {
    call = new Voice({
      signal: sdp => {
        if (!call || id !== sequence) return;
        status(2,'Connecting · Mic on');
        send({voice:'start',id,sdp});
      },
      state: () => {
        if (!call || id !== sequence) return;
        active = true;
        mic.disabled = false;
        updateStatus();
      },
      message: message => {
        if (!call || id !== sequence) return;
        if (message.type === 'error') return failure('Codex voice error. Try starting again.');
        if (message.type === 'response.created') processing = true;
        if (message.type === 'response.done' || message.type === 'input_audio_buffer.speech_started') processing = false;
      },
      failure,
      meter: (input, output, bands) => {
        if (!call || id !== sequence) return;
        if (output > .019) speakingUntil = performance.now() + 360;
        hud.energy = muted ? 0 : Math.max(input,output);
        hud.bands = muted ? [0,0,0] : bands;
        updateStatus();
      },
    });
    jarvis.hidden = true;
    callBar.hidden = false;
    stats.hidden = true;
    $('#details').ariaExpanded = 'false';
    status(2,'Connecting…');
    wake();
    call.start().catch(e => failure(e.name === 'NotAllowedError'
      ? 'Microphone blocked. Allow it in Chromium to use voice.'
      : 'Could not open audio. Check the microphone and try again.'));
  } catch {
    endCall();
    notice('Voice needs microphone and WebRTC support.');
  }
}
function receive(event) {
  if (!call || event.id !== sequence) return;
  const current = call;
  if (event.voice === 'answer') {
    current.answer(event.sdp).catch(() => {
      if (call === current) endCall('Codex audio connection failed.');
    });
  } else if (event.voice === 'busy') endCall('Previous call is closing. Retry in a moment.');
  else if (event.voice === 'ended') endCall(active ? 'Codex voice disconnected.' : 'Could not start voice. Check Codex sign-in and the terminal.');
}
jarvis.onclick = toggle;
$('#beginVoice').onclick = begin;
$('#cancelVoice').onclick = () => consent.close();
$('#hangup').onclick = () => endCall();
mic.onclick = () => {
  if (!active) return;
  muted = !muted;
  call.mute(muted);
  mic.textContent = muted ? 'Unmute' : 'Mute';
  updateStatus();
};
speaker.onclick = () => {
  if (!call) return;
  const quiet = call.output.muted = !call.output.muted;
  speaker.ariaPressed = String(quiet);
  describe(speaker,quiet ? 'Restore playback' : 'Silence playback');
};
document.addEventListener('freeze', () => endCall());
window.addEventListener('offline', () => endCall('Offline. Start voice again when connected.'));
window.jarvisVoice = {show,toggle,receive,end:endCall};

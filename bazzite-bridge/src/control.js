// Served only by a control-enabled host. Keep keyboard focus on the video,
// never the surrounding browser, pairing form, or viewer toolbar.
'use strict';
(() => {
  const toggle = $('#control');
  let size, active = false, timer, pending, frame;
  const buttons = new Set(), keys = new Map();
  const remainder = [0, 0];

  // Browser physical key positions -> Linux input-event codes.
  const codes = new Map();
  function row(start, names) {
    names.split(' ').forEach((name, i) => codes.set(name, start + i));
  }
  row(1, 'Escape Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace Tab');
  row(16, 'KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Enter ControlLeft');
  row(30, 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backquote ShiftLeft Backslash');
  row(44, 'KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight NumpadMultiply AltLeft Space CapsLock');
  row(59, 'F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 NumLock ScrollLock');
  row(71, 'Numpad7 Numpad8 Numpad9 NumpadSubtract Numpad4 Numpad5 Numpad6 NumpadAdd Numpad1 Numpad2 Numpad3 Numpad0 NumpadDecimal');
  row(86, 'IntlBackslash F11 F12');
  row(96, 'NumpadEnter ControlRight NumpadDivide');
  row(100, 'AltRight');
  row(102, 'Home ArrowUp PageUp ArrowLeft ArrowRight End ArrowDown PageDown Insert Delete');
  row(125, 'MetaLeft MetaRight');

  text('title', 'Connect to your PC');
  text('instruction', 'Enter the 8-digit code shown by Screen Viewer on your PC.');
  $('#privacy').lastChild.textContent = ' Control with permission';
  function send(...args) {
    if (ws?.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 16384) { disconnect(); return; }
    ws.send(JSON.stringify(args));
  }
  function reset(notify = true) {
    if (!active) return;
    active = false;
    clearInterval(timer);
    cancelAnimationFrame(frame);
    pending = frame = null;
    buttons.clear();
    keys.clear();
    remainder.fill(0);
    if (notify) send('release');
    toggle.ariaPressed = 'false';
    toggle.querySelector('span').textContent = 'Control PC';
    video.classList.remove('controlling');
    text('liveLabel', 'Viewing');
    wake();
  }
  function enable() {
    if (!size || player.hidden || document.hidden || ws?.readyState !== WebSocket.OPEN) return;
    video.focus({preventScroll:true});
    if (document.activeElement !== video) return;
    active = true;
    send('focus');
    timer = setInterval(() => send('alive'), 800);
    toggle.ariaPressed = 'true';
    toggle.querySelector('span').textContent = 'Release · Esc';
    video.classList.add('controlling');
    text('liveLabel', 'Controlling');
    notice('Mouse and keyboard connected · Esc to release');
  }
  window.remoteInput = {
    receive(data) {
      if (data.control) {
        size = data.control;
        video.tabIndex = -1;
        toggle.hidden = false;
        text('liveLabel', 'Viewing');
      }
      if (data.paused) reset(false);
    },
    stop() { reset(false); size = null; toggle.hidden = true; }
  };
  // Prevent pointer clicks on Release from blurring the video and re-enabling control.
  toggle.onmousedown = e => e.preventDefault();
  toggle.onclick = () => active ? reset() : enable();
  video.onblur = () => reset();
  window.addEventListener('blur', () => reset());
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  video.addEventListener('pointercancel', () => reset());

  function keyboard(e) {
    if (!active || e.target !== video) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    const down = e.type === 'keydown';
    if (e.code === 'Escape' && !e.shiftKey && down) return reset();
    const key = codes.get(e.code);
    if (!key || keys.has(e.code) === down) return;
    if (down) keys.set(e.code, key);
    else keys.delete(e.code);
    send('key', key, down);
    // macOS can swallow key-up events for shortcuts held with Command.
    if (!down && e.code.startsWith('Meta')) {
      for (const [name, n] of keys) {
        if (!/^(Control|Shift|Alt|Meta)/.test(name)) { send('key', n, false); keys.delete(name); }
      }
    }
  }
  for (const type of ['keydown','keyup']) window.addEventListener(type, keyboard, true);

  // Undo both CSS fit/fill and the encoder's internal 16:9 letterbox.
  function point(e) {
    const r = video.getBoundingClientRect();
    const scale = (video.classList.contains('fill') ? Math.max : Math.min)(r.width/16, r.height/9);
    const factor = scale * Math.min(16/size[0], 9/size[1]);
    const x = .5 + (e.clientX - r.left - r.width/2)/(size[0]*factor);
    const y = .5 + (e.clientY - r.top - r.height/2)/(size[1]*factor);
    if (!buttons.size && (x < 0 || x > 1 || y < 0 || y > 1)) return null;
    return [x,y].map(n => Math.max(0, Math.min(1, n)));
  }
  function flush() {
    frame = null;
    if (active && pending) send('move', ...pending);
    pending = null;
  }
  video.onpointermove = e => {
    if (!active) return;
    pending = point(e);
    if (!frame) frame = requestAnimationFrame(flush);
  };
  function move(e) {
    cancelAnimationFrame(frame);
    pending = point(e);
    if (!pending) { frame = null; return false; }
    flush();
    return true;
  }
  video.onpointerdown = e => {
    if (!active || e.button < 0 || e.button > 2 || !move(e)) return;
    e.preventDefault();
    video.setPointerCapture(e.pointerId);
    buttons.add(e.button);
    send('button', e.button, true);
  };
  video.onpointerup = e => {
    if (!active || !buttons.has(e.button)) return;
    move(e);
    buttons.delete(e.button);
    send('button', e.button, false);
  };
  video.onlostpointercapture = () => { if (buttons.size) reset(); };
  for (const type of ['contextmenu','auxclick','dragstart']) {
    video.addEventListener(type, e => { if (active) e.preventDefault(); });
  }
  video.addEventListener('wheel', e => {
    if (!active) return;
    e.preventDefault();
    if (!move(e)) return;
    const unit = [1/60,1/3,6][e.deltaMode] || 1/60;
    [e.deltaY,e.deltaX].forEach((delta,axis) => {
      remainder[axis] += delta * unit;
      const n = Math.trunc(remainder[axis]);
      remainder[axis] -= n;
      if (n) send('scroll', axis, Math.max(-8, Math.min(8, n)));
    });
  }, {passive:false});
})();

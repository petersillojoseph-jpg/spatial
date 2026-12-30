// Served only by a control-enabled host. Keep keyboard focus on the video,
// never the surrounding browser, pairing form, or viewer toolbar.
'use strict';
(() => {
  const toggle = $('#control'), windowed = $('#windowed');
  let capture, lockedKeys = false, starting = false;
  let swipe = 0, swipeUsed = false, swipeTimer;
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
  // Keep the visible viewer awake even before Control PC is selected.
  let sentinel, acquiring = false, live = false, viewTimer;
  function viewing() {
    clearInterval(viewTimer);
    const visible = live && !document.hidden;
    if (size) send('viewing', visible);
    if (visible && size) viewTimer = setInterval(() => send('viewing', true), 10000);
    displayPower();
  }
  async function displayPower() {
    if (!live || document.hidden) {
      const old = sentinel;
      sentinel = null;
      if (old) await old.release().catch(() => {});
      return;
    }
    if (sentinel || acquiring) return;
    acquiring = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!live || document.hidden) { await lock.release(); return; }
      sentinel = lock;
      text('awake', 'Staying awake');
      lock.addEventListener('release', () => {
        if (sentinel !== lock) return;
        sentinel = null;
        text('awake', 'System default');
      }, {once:true});
    } catch { text('awake', 'System default'); }
    finally { acquiring = false; }
  }
  video.addEventListener('playing', () => {
    if (!pc) return;
    live = true;
    $('#awakeLabel').hidden = $('#awake').hidden = false;
    viewing();
  });
  video.addEventListener('pause', () => {
    if (!live) return;
    live = false;
    reset();
    viewing();
  });
  document.addEventListener('visibilitychange', viewing);
  window.addEventListener('focus', displayPower);

  function unlock(session) {
    if (capture !== session) return;
    capture = null;
    lockedKeys = false;
    navigator.keyboard?.unlock?.();
    if (document.pointerLockElement === video) document.exitPointerLock();
    if (session.entered && document.fullscreenElement === player) document.exitFullscreen().catch(() => {});
    player.classList.remove('captured');
  }
  function reset(notify = true) {
    if (capture) unlock(capture);
    if (!active) return;
    active = false;
    clearInterval(timer);
    clearTimeout(swipeTimer);
    swipe = 0;
    swipeUsed = false;
    windowed.hidden = false;
    $('#notice').hidden = true;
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
    if (!live || !size || player.hidden || document.hidden || ws?.readyState !== WebSocket.OPEN) return;
    video.focus({preventScroll:true});
    if (document.activeElement !== video || !document.hasFocus()) return;
    active = true;
    windowed.hidden = true;
    send('focus');
    timer = setInterval(() => send('alive'), 800);
    toggle.ariaPressed = 'true';
    toggle.querySelector('span').textContent = capture ? 'Release' : 'Release · Esc';
    video.classList.add('controlling');
    text('liveLabel', 'Controlling');
    notice(capture ? 'PC control · Ctrl + Shift + Space to release' : 'Windowed control · Esc to release');
  }

  async function fullControl() {
    if (!size || starting || active || player.hidden || document.hidden) return;
    if (!video.requestPointerLock || !document.fullscreenEnabled) {
      notice('Fullscreen capture unavailable · Choose Windowed');
      return;
    }
    const session = capture = {entered: !document.fullscreenElement};
    starting = true;
    try {
      // Fullscreen consumes the click activation. Ask for pointer lock first.
      const results = await Promise.allSettled([
        video.requestPointerLock(),
        session.entered ? player.requestFullscreen() : Promise.resolve()
      ]);
      if (capture !== session || results.some(r => r.status === 'rejected') ||
          document.pointerLockElement !== video || document.fullscreenElement !== player) return;
      try {
        await navigator.keyboard.lock();
        if (capture !== session) { navigator.keyboard.unlock(); return; }
        lockedKeys = true;
      } catch { /* OS-reserved shortcuts stay local. */ }
      if (capture !== session || document.pointerLockElement !== video ||
          document.fullscreenElement !== player) return;
      if (!stats.hidden) $('#details').click();
      enable();
      if (active) {
        player.classList.add('captured');
        if (!lockedKeys) notice('Mouse captured · Some shortcuts stay local · Esc releases');
      }
    } catch {
      // Unsupported browser combinations can also throw synchronously.
    } finally {
      starting = false;
      if (!active) {
        if (capture === session) {
          unlock(session);
          if (size) notice('Capture unavailable · Allow mouse capture or choose Windowed');
        } else {
          // A late permission result must never restore a cancelled capture.
          if (document.pointerLockElement === video) document.exitPointerLock();
          if (session.entered && document.fullscreenElement === player) document.exitFullscreen().catch(() => {});
        }
      }
    }
  }
  document.addEventListener('pointerlockchange', () => {
    if (capture && active && document.pointerLockElement !== video) reset();
  });
  document.addEventListener('fullscreenchange', () => {
    if (capture && active && document.fullscreenElement !== player) reset();
  });
  window.remoteInput = {
    receive(data) {
      if (data.control) {
        size = data.control;
        if (live) viewing();
        video.tabIndex = -1;
        toggle.hidden = windowed.hidden = false;
        text('liveLabel', 'Viewing');
      }
      if (data.paused) reset(false);
    },
    stop() {
      live = false;
      clearInterval(viewTimer);
      displayPower();
      reset(false);
      size = null;
      toggle.hidden = windowed.hidden = true;
    }
  };
  // Prevent pointer clicks on Release from blurring the video and re-enabling control.
  toggle.onmousedown = e => e.preventDefault();
  toggle.onclick = () => active ? reset() : fullControl();
  windowed.onclick = () => { if (!starting && !active) enable(); };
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
    if (down && e.code === 'Space' && e.ctrlKey && e.shiftKey) return reset();
    if (down && e.code === 'Escape' && !lockedKeys && !e.shiftKey) return reset();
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
    if (active && pending) {
      if (!capture) send('move', ...pending);
      else if (pending[0] || pending[1]) send('relative', ...pending);
    }
    pending = null;
  }
  // Locked mouse events report deltas even at the edge. Sum every sample,
  // retaining button ordering without sending one message per hardware tick.
  video.onmousemove = e => {
    if (!active || !capture) return;
    pending ??= [0,0];
    pending[0] = Math.max(-2048, Math.min(2048, pending[0] + e.movementX));
    pending[1] = Math.max(-2048, Math.min(2048, pending[1] + e.movementY));
    if (!frame) frame = requestAnimationFrame(flush);
  };
  video.onpointermove = e => {
    if (!active || capture) return;
    pending = point(e);
    if (!frame) frame = requestAnimationFrame(flush);
  };
  function move(e) {
    cancelAnimationFrame(frame);
    if (capture) { flush(); return true; }
    pending = point(e);
    if (!pending) { frame = null; return false; }
    flush();
    return true;
  }
  // Mouse events distinguish overlapping button presses under pointer lock.
  video.onmousedown = video.onpointerdown = e => {
    if (Boolean(capture) !== (e.type === 'mousedown')) return;
    if (!active || e.button < 0 || e.button > 2 || !move(e)) return;
    e.preventDefault();
    if (!capture) video.setPointerCapture(e.pointerId);
    buttons.add(e.button);
    send('button', e.button, true);
  };
  video.onmouseup = video.onpointerup = e => {
    if (Boolean(capture) !== (e.type === 'mouseup')) return;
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
    // Option + horizontal trackpad scroll substitutes for a macOS Spaces swipe.
    // Emit GNOME's Ctrl+Alt+Arrow once per swipe, including inertial scrolling.
    if (swipeUsed || (e.altKey && (swipe || Math.abs(e.deltaX) > Math.abs(e.deltaY)))) {
      clearTimeout(swipeTimer);
      swipeTimer = setTimeout(() => { swipe = 0; swipeUsed = false; }, 300);
      if (swipeUsed || !e.altKey) return;
      swipe += e.deltaX * ([1,16,100][e.deltaMode] || 1);
      if (Math.abs(swipe) < 48) return;
      swipeUsed = true;
      const arrow = swipe < 0 ? 105 : 106;
      const held = new Set(keys.values());
      if (held.has(arrow)) return;
      const chord = [29,56,arrow].filter(key => !held.has(key));
      for (const key of chord) send('key', key, true);
      for (const key of chord.reverse()) send('key', key, false);
      return;
    }
    const unit = [1/60,1/3,6][e.deltaMode] || 1/60;
    [e.deltaY,e.deltaX].forEach((delta,axis) => {
      remainder[axis] += delta * unit;
      const n = Math.trunc(remainder[axis]);
      remainder[axis] -= n;
      if (n) send('scroll', axis, Math.max(-8, Math.min(8, n)));
    });
  }, {passive:false});
})();

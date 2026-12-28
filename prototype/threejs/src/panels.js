import { pen } from './paint.js'
import { layouts, presets, places, glyph, macros, gestures, mapping, conflict } from './model.js'
import { apps, appColors, appIcons } from './desktop.js'
const white = '#f9faf8',
  gray = '#d0d4d4',
  mint = '#bcf0d7',
  ink = '#192222',
  wash = '#ffffff18'
export const sizes = {
  connect: [562, 296],
  status: [528, 82],
  display: [648, 158],
  layout: [670, 216],
  presets: [684, 174],
  dock: [674, 136],
  quick: [512, 370],
  gesture: [890, 548],
  note: [510, 209],
  history: [564, 366],
  env: [740, 226],
  memory: [510, 257],
  restore: [488, 209],
  notice: [360, 70],
  keys: [1138, 404],
  pad: [513, 404],
  desk: [686, 90],
  shelf: [424, 70],
  entry: [448, 70],
}
export function drawPanel(c, name, s, maps) {
  const [w, h] = sizes[name],
    { ctx, rect, text, icon, hit, hits, photo } = pen(c)
  ctx.clearRect(0, 0, c.width, c.height)
  ctx.save()
  ctx.scale(c.width / w, c.height / h)
  const tx = (label, x, y, f = 19, color = white, weight = 500) =>
    text(label, x, y, f, color, weight, 'center')
  function btn(id, x, y, a, b, label = '', ic = '', on = false, f = 18) {
    let hot = s.hover === id,
      down = s.press === id,
      p = down ? 3 : 0
    hit(id, x, y, a, b)
    let col = on ? ink : white
    rect(
      x + p,
      y + p,
      a - 2 * p,
      b - 2 * p,
      Math.min(12, b * 0.42),
      down ? '#9baaac' : on ? mint : hot ? '#ffffff40' : wash,
    )
    if (ic) icon(ic, label ? x + 24 : x + a / 2, y + b / 2, 21, col)
    if (label) tx(label, x + a / 2 + (ic ? 13 : 0), y + b / 2 + 1, f, col, 560)
  }
  function title(t, close = true) {
    text(t, 26, 33, 23, white, 590)
    if (close) btn('tool:' + name, w - 57, 13, 39, 39, '', 'x')
  }
  function slider(id, x, y, a, f, t, val) {
    text(t, x, y, 17, gray)
    let left = x + 103,
      len = a - 168
    rect(left, y - 3, len, 6, 3, '#ffffff38')
    rect(left, y - 3, len * f + 0.1, 6, 3, mint)
    rect(left + len * f - 8, y - 8, 16, 16, 8, white)
    hit(id, left, y - 19, len, 38)
    text(val, x + a, y, 17, white, 500, 'right')
  }
  function choices(data, k, x, y, width, get) {
    data.forEach((v, i) => btn(k + ':' + i, x + i * width, y, width - 7, 43, v, '', i === get, 16))
  }
  function diagram(i, x, y, col) {
    let r = (a, b, c, d) => rect(x + a, y + b, c, d, 2, col, 2.1)
    if (i === 0) {
      r(-30, -17, 35, 34)
      r(10, -17, 21, 14)
      r(10, 3, 21, 14)
    }
    if (i === 1) {
      r(-35, -10, 18, 20)
      r(-12, -13, 24, 26)
      r(17, -10, 18, 20)
    }
    if (i === 2) {
      for (let j = 0; j < 4; j++) r(j % 2 ? 3 : -26, j > 1 ? 3 : -17, 23, 14)
    }
    if (i === 3) r(-33, -12, 66, 24)
    if (i === 4) {
      r(-30, -17, 13, 34)
      r(-12, -13, 24, 26)
      r(17, -17, 13, 34)
    }
  }
  switch (name) {
    case 'connect':
      icon('monitor', 46, 46, 31, mint)
      text('Connect to computer', 78, 47, 25, white, 590)
      rect(25, 88, 512, 88, 16, wash)
      icon('laptop', 67, 132, 34)
      text('Bazzite', 104, 117, 22, white, 570)
      text(s.link ? 'Starting wireless stream…' : 'Available on this network', 104, 148, 17, gray)
      icon(s.link ? 'refresh-cw' : 'wifi', 493, 132, 25, mint)
      btn('connect', 25, 207, 512, 61, s.link ? 'Connecting…' : 'Connect', '', true, 21)
      break
    case 'status':
      icon('wifi', 38, 41, 25, mint)
      text('Connected', 68, 42, 20, white, 600)
      tx('90 Hz     ·     14 ms     ·     82 Mbps', 349, 42, 19, gray)
      break
    case 'display':
      ;['add', 'curve', 'portrait', 'snap', 'min', 'close'].forEach((id, i) =>
        btn(
          id,
          15 + i * 104,
          14,
          96,
          48,
          ['Add', 'Curve', 'Turn', 'Snap', 'Hide', 'Close'][i],
          ['plus', 'radius', 'rotate-cw', 'scan-line', 'minus', 'x'][i],
          id === 'curve' && s.displays[s.active].bend,
          15,
        ),
      )
      slider(
        'yaw',
        23,
        90,
        288,
        (s.displays[s.active].ry + 0.9) / 1.8,
        'Rotation',
        Math.round(s.displays[s.active].ry * 57) + '°',
      )
      slider(
        'depth',
        329,
        90,
        293,
        (-s.displays[s.active].z - 0.89) / 1.05,
        'Distance',
        (-s.displays[s.active].z).toFixed(2) + ' m',
      )
      slider(
        'size',
        23,
        130,
        599,
        (s.displays[s.active].w - 0.38) / 1.4,
        'Width',
        Math.round(s.displays[s.active].w * 100) + ' cm',
      )
      break
    case 'layout':
    case 'presets': {
      let tile = name === 'layout',
        all = tile ? layouts : presets,
        unit = (w - 38) / all.length
      title(tile ? 'Arrange displays' : 'Workspaces')
      all.forEach((l, i) => {
        let x = 22 + i * unit,
          on = i === (tile ? s.layout : s.space)
        btn((tile ? 'layout:' : 'preset:') + i, x, 65, unit - 7, 88, '', '', on)
        diagram(tile ? i : [1, 0, 2, 3][i], x + unit / 2 - 4, 97, on ? ink : white)
        tx(l, x + unit / 2 - 4, 133, 16, on ? ink : white, 560)
      })
      if (tile)
        slider('gap', 25, 183, 617, (s.gap - 0.016) / 0.14, 'Spacing', Math.round(s.gap * 100) + ' cm')
      break
    }
    case 'entry':
      ;['dock', 'tool:layout', 'desk', 'qa', 'tool:memory', 'tool:env', 'tool:gesture'].forEach((id, i) =>
        btn(
          id,
          10 + i * 62,
          10,
          54,
          50,
          '',
          ['dock', 'panels-top-left', 'keyboard', 'grid-2x2', 'save', 'mountain', 'hand'][i],
        ),
      )
      break
    case 'shelf': {
      let a = s.displays.map((d, i) => (d.min ? i : -1)).filter((i) => i >= 0)
      a.forEach((i, j) =>
        btn(
          'restore:' + i,
          10 + (j * 404) / a.length,
          10,
          404 / a.length - 4,
          50,
          apps[s.displays[i].app],
          'monitor-up',
        ),
      )
      break
    }
    case 'dock': {
      let all = [...new Set([...s.pin, ...s.running])]
      const unit = Math.min(98, 552 / all.length)
      all.forEach((a, i) => {
        let x = 19 + (i + 0.5) * unit,
          id = 'app:' + a,
          hot = s.hover === id || s.press === id,
          r = Math.min(unit - 6, hot ? 85 : 63) - (s.press === id ? 6 : 0),
          y = hot ? 53 : 63
        rect(x - r / 2, y - r / 2, r, r, 15, appColors[a])
        icon(appIcons[a], x, y, r * 0.54, ink)
        hit(id, x - unit / 2, 5, unit, 121)
        if (!hot && s.pin.includes(a)) rect(x - 3, 111, 6, 6, 3, mint)
        if (hot) tx(apps[a], x, 113, 16, white, 600)
      })
      btn('pin', w - 86, 31, 63, 64, '', s.pin.includes(s.displays[s.active].app) ? 'pin-off' : 'pin')
      break
    }
    case 'quick':
      text('Quick Actions', 22, 35, 22, white, 610)
      hit('moveQ', 0, 0, 222, 70)
      ;['edit', 'anchor', 'page', 'qa'].forEach((k, i) =>
        btn(
          k,
          264 + i * 59,
          13,
          52,
          45,
          '',
          ['pencil', 'anchor', 'chevron-right', 'x'][i],
          (k === 'edit' && s.edit) || (k === 'anchor' && s.anchor),
        ),
      )
      for (let i = 0; i < 6; i++) {
        let j = s.page * 6 + i,
          a = s.order[j],
          x = 16 + (i % 3) * 162,
          y = 73 + Math.floor(i / 3) * 114,
          on = s.slot === j
        btn('macro:' + j, x, y, 154, 106, '', '', on)
        icon(glyph[a], x + 77, y + 37, 31, on ? ink : [mint, '#dce2ec', '#ffdbaf'][i % 3])
        tx(a === 4 && s.mute ? 'Unmute' : macros[a], x + 77, y + 80, 18, on ? ink : white, 530)
      }
      if (s.edit) {
        btn(
          'replace',
          16,
          304,
          480,
          50,
          s.slot < 0
            ? 'Choose a key to edit'
            : 'Change action  ·  ' + macros[s.order[s.slot]] + '     /     Tap another to swap',
          '',
          false,
          16,
        )
      } else {
        tx(s.page + 1 + '  /  2', 59, 330, 17, gray)
        slider('qs', 133, 331, 347, (s.qs - 0.7) / 0.65, 'Size', Math.round(s.qs * 100) + '%')
      }
      break
    case 'gesture': {
      title('Hand gestures')
      let a = s.hand,
        g = s.gesture,
        val = s.map[a][g]
      rect(22, 74, 262, 390, 20, '#11181d55')
      tx('Live preview', 152, 107, 19, gray)
      choices(['Left', 'Right'], 'hand', 36, 405, 121, a)
      choices(gestures, 'gesture', 307, 75, 112, g)
      text('Assigned action', 310, 158, 19, gray, 570)
      mapping.forEach((label, i) =>
        btn(
          'assign:' + i,
          307 + (i % 4) * 140,
          185 + Math.floor(i / 4) * 52,
          134,
          44,
          label,
          '',
          val === i,
          16,
        ),
      )
      slider('sense', 309, 317, 550, s.sense[a] / 100, 'Sensitivity', s.sense[a] + '%')
      slider('delay', 309, 367, 550, s.delay[a] / 1000, 'Delay', s.delay[a] + ' ms')
      if (conflict(s))
        text(
          'Already assigned to ' +
            gestures[s.map[a].findIndex((k, i) => k === val && i !== g)] +
            '. Choose another action.',
          310,
          426,
          18,
          '#ffd4a0',
        )
      else
        text(
          s.test ? 'Recognised    ·    ' + mapping[val] : gestures[g] + '    →    ' + mapping[val],
          310,
          426,
          19,
          mint,
        )
      btn('test', 308, 471, 263, 54, 'Test gesture', 'hand')
      btn('saveGesture', 582, 471, 281, 54, 'Save changes', 'check', !conflict(s))
      break
    }
    case 'note':
      icon('messages-square', 38, 35, 24, mint)
      text('Maya Chen', 70, 35, 20, white, 610)
      text('now', 416, 35, 15, gray, 430, 'right')
      btn('dismiss', 448, 14, 42, 42, '', 'x')
      text('The field notes are ready for review.', 28, 89, 21)
      if (s.open) text('I added the last two samples from the lake.', 28, 128, 17, gray)
      btn(
        'expand',
        22,
        151,
        224,
        41,
        s.open ? 'Collapse' : 'Expand',
        s.open ? 'chevron-up' : 'chevron-down',
      )
      btn('history', 254, 151, 234, 41, 'History', 'history')
      break
    case 'history':
      title('Notifications')
      btn('focus', 22, 72, 520, 58, s.focus ? 'Focus is on' : 'Enable Focus', 'moon', s.focus)
      if (s.alerts === 0) tx('No notifications', 282, 208, 21, gray)
      ;['Backup completed', 'Field trip tomorrow', 'Field notes ready']
        .slice(0, s.alerts)
        .reverse()
        .forEach((v, i) => {
          icon('bell', 45, 166 + 48 * i, 21, gray)
          text(v, 74, 168 + 48 * i, 19)
          text(['now', '8 min', '24 min'][i], 519, 168 + 48 * i, 16, gray, 400, 'right')
        })
      btn('clear', 22, 301, 520, 46, 'Clear all', 'trash-2')
      break
    case 'env':
      title('Environment')
      places.forEach((l, i) => {
        let x = 22 + i * 176,
          on = (s.amount ? s.place : 0) === i
        btn('place:' + i, x, 66, 168, 90, '', '', on)
        ctx.save()
        ctx.beginPath()
        ctx.roundRect(x + 4, 70, 160, 49, 8)
        ctx.clip()
        photo(maps[i].image, x + 4, 70, 160, 49, [0.78, 0.691, 0.605, 0.46][i], 0.489, 0.287)
        ctx.restore()
        tx(l, x + 84, 137, 17, on ? ink : white, 560)
      })
      slider('amount', 26, 190, 686, s.amount, 'Immersion', Math.round(s.amount * 100) + '%')
      break
    case 'memory':
      title('Room memory')
      icon('armchair', 54, 112, 31, mint)
      text('Window desk', 91, 100, 22, white, 590)
      text(
        s.displays.length +
          ' displays' +
          (s.desk ? '   ·   Desk Mode' : '') +
          (s.qa ? '   ·   Quick Actions' : ''),
        91,
        133,
        16,
        gray,
      )
      btn('save', 22, 178, 151, 56, 'Save', 'save', true)
      btn('leave', 181, 178, 149, 56, 'Leave', 'log-out')
      btn('recall', 338, 178, 150, 56, 'Restore', 'history')
      break
    case 'restore':
      icon('scan-line', 52, 55, 36, mint)
      text('Window desk recognised', 92, 54, 23, white, 590)
      tx(s.memory ? 'Saved arrangement available' : 'Ready to start', 244, 98, 18, gray)
      btn('recall', 22, 131, 444, 55, s.memory ? 'Restore workspace' : 'Connect', '', true)
      break
    case 'notice':
      icon('check', 38, 35, 23, mint)
      tx(s.notice, 193, 35, 21)
      break
    case 'desk':
      slider('ks', 22, 45, 249, (s.ks - 0.7) / 0.65, 'Keyboard', Math.round(s.ks * 100) + '%')
      slider('ts', 295, 45, 249, (s.ts - 0.7) / 0.65, 'Trackpad', Math.round(s.ts * 100) + '%')
      btn('left', 565, 18, 51, 54, '', 'hand', s.left)
      btn('desk', 623, 18, 48, 54, '', 'x')
      break
    case 'keys': {
      const rows = [
        '1 2 3 4 5 6 7 8 9 0 - = delete',
        'tab q w e r t y u i o p [ ]',
        'caps a s d f g h j k l ; return',
        'shift z x c v b n m , . / shift',
        'ctrl alt cmd space cmd ← ↑ ↓ →',
      ]
      rows.forEach((l, i) => {
        let row = l.split(' '),
          length = (k) =>
            ({ delete: 1.8, return: 2.1, tab: 1.45, caps: 1.88, shift: 2.28, space: 6.3, cmd: 1.28 })[k] ||
            1,
          unit = 1105 / row.reduce((a, k) => a + length(k), 0),
          x = 18
        row.forEach((k) => {
          let a = unit * length(k) - 6,
            y = 17 + i * 75,
            id = 'key:' + k,
            down = k === s.key,
            hot = s.hover === id,
            p = down ? 3 : 0
          rect(x, y, a, 70, 10, '#080a0c96')
          rect(x + p, y + p, a - p * 2, 66, 10, down ? mint : hot ? '#879091' : '#eeeeecdf')
          tx(
            { delete: '⌫', return: 'return', space: '', shift: '⇧' }[k] ??
              (k.length === 1 ? k.toUpperCase() : k),
            x + a / 2,
            y + 34 + p,
            k.length === 1 ? 26 : 21,
            ink,
            570,
          )
          hit(id, x, y, a, 70)
          x += a + 6
        })
      })
      break
    }
    case 'pad':
      rect(9, 9, 495, 386, 22, '#e2e5e19c')
      rect(27, 340, 461, 2, 1, '#252e2e4f')
      rect(256, 342, 2, 39, 1, '#252e2e58')
      if (s.cursor) {
        rect(27 + s.cx * 446, 15 + s.cy * 298, 26, 26, 13, '#26333770')
        rect(33 + s.cx * 446, 21 + s.cy * 298, 14, 14, 7, white)
      }
      hit('pad', 0, 0, 513, 404)
      break
  }
  ctx.restore()
  return hits
}

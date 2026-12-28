import { pen } from './paint.js'
export const apps = ['Code', 'Terminal', 'Browser', 'Files', 'Music', 'Notes', 'Studio', 'Games']
export const appIcons = [
  'code-xml',
  'square-terminal',
  'globe',
  'folder',
  'music-2',
  'notebook-pen',
  'palette',
  'gamepad-2',
]
export const appColors = [
  '#86bce8',
  '#a2dfbe',
  '#f4bd78',
  '#9cc5dd',
  '#f7a59a',
  '#e6c979',
  '#b7addf',
  '#b8d477',
]
const ink = '#222827',
  paper = '#f5f4f1',
  green = '#a2dfbb',
  gray = '#9ea4ac',
  sub = '#6a706f'
export function desktop(c, app, ratio, maps, s) {
  const { ctx, rect, text, icon, photo } = pen(c)
  const h = 800,
    w = Math.round(h * ratio),
    dark = [0, 1, 4, 7].includes(app),
    fg = dark ? '#f4f5f6' : ink,
    mut = dark ? gray : sub,
    narrow = w < 990
  ctx.save()
  ctx.scale(c.width / w, c.height / h)
  const mono = (t, x, y, size = 19, col = fg) => text(t, x, y, size, col, 450, 'left', 'Menlo, monospace')
  rect(0, 0, w, h, 0, dark ? '#191d23' : paper)
  rect(0, 0, w, 34, 0, '#101214')
  rect(18, 14, 26, 6, 3, '#fff')
  rect(52, 14, 6, 6, 3, '#929394')
  if (w > 490) text('Mon  28 Dec     10∶24', w / 2, 18, 15, 'white', 540, 'center')
  ;['wifi', 'volume-2', 'battery-full'].forEach((k, i) => icon(k, w - 82 + i * 29, 17, 18))
  rect(0, 34, w, 55, 0, dark ? '#292d34' : '#e6e6e4')
  icon('panel-left', 29, 61, 20, mut)
  text(
    [
      'terrain.ts  —  atlas',
      'alex@bazzite: ~/Projects/atlas',
      'Field notes',
      'Home   /   Projects',
      'Listening queue',
      'Geography   /   Revision',
      'Editor    /    Alps',
      'Library',
    ][app],
    w / 2,
    62,
    17,
    fg,
    550,
    'center',
  )
  if (app === 2) {
    icon('arrow-left', 70, 61, 19, mut)
    icon('arrow-right', 107, 61, 19, mut)
    if (w > 600) {
      rect(w * 0.23, 42, w * 0.54, 39, 10, '#fafafa')
      icon('lock', w * 0.23 + 24, 61, 17, sub)
      text('fieldnotes.local / regions / alps', w / 2, 62, 17, ink, 450, 'center')
    }
  }
  if (w > 610) {
    icon('minus', w - 106, 61, 17, mut)
    icon('square', w - 69, 61, 14, mut)
  }
  rect(w - 44, 46, 30, 30, 15, dark ? '#454a51' : '#d8d8d5')
  icon('x', w - 29, 61, 17, fg)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 89, w, 711)
  ctx.clip()
  if (app === 0) {
    const off = narrow ? 0 : 274
    if (!narrow) {
      rect(0, 89, 55, 712, 0, '#20242a')
      rect(55, 89, 219, 712, 0, '#171a1f')
      ;['files', 'search', 'git-branch', 'bug', 'blocks', 'circle-user-round', 'settings'].forEach((k, i) =>
        icon(k, 27, i < 5 ? 119 + i * 56 : 680 + (i - 5) * 53, 26, i ? gray : fg),
      )
      text('EXPLORER', 77, 117, 14, gray, 600)
      icon('ellipsis', 244, 117, 19)
      ;[
        'ATLAS',
        'public',
        'src',
        'camera.ts',
        'index.ts',
        'terrain.ts',
        'water.ts',
        'tests',
        'index.html',
        'package.json',
        'README.md',
        'tsconfig.json',
      ].forEach((t, i) => {
        let x = i === 0 ? 76 : i >= 3 && i <= 6 ? 118 : 96,
          y = 159 + i * 35
        if (i === 5) rect(56, y - 17, 218, 34, 0, '#303843')
        if (t.endsWith('.ts')) text('TS', x - 9, y, 13, '#76b3e0', 600)
        else
          icon(
            t.includes('.') ? 'file-text' : i === 2 || i === 0 ? 'chevron-down' : 'chevron-right',
            x,
            y,
            16,
            gray,
          )
        text(t, x + 20, y, 16, i === 5 ? fg : '#bec4cc', i === 0 ? 650 : 450)
      })
    }
    rect(off, 89, w - off, 48, 0, '#15181d')
    rect(off, 89, 179, 48, 0, '#191d23')
    rect(off, 89, 179, 2, 0, green)
    text('TS', off + 19, 113, 15, '#76b3e0', 600)
    text('terrain.ts', off + 52, 113, 17)
    icon('x', off + 155, 113, 14, gray)
    text('index.ts', off + 207, 113, 17, gray)
    text('src    ›    terrain.ts    ›    makeTerrain', off + 22, 156, 15, gray)
    const lines = [
      "import { PlaneGeometry, Vector3 } from 'three'",
      "import { elevation } from './noise'",
      '',
      'const SIZE = 120',
      'const STEPS = 256',
      '',
      'export function makeTerrain(seed: number) {',
      '  const mesh = new PlaneGeometry(',
      '    SIZE, SIZE, STEPS, STEPS',
      '  )',
      '  const points = mesh.attributes.position',
      '  const v = new Vector3()',
      '',
      '  for (let i = 0; i < points.count; i++) {',
      '    v.fromBufferAttribute(points, i)',
      '    const y = elevation(v.x, v.y, seed)',
      '    points.setZ(i, y)',
      '  }',
      '  mesh.computeVertexNormals()',
      '  return mesh',
      '}',
    ]
    let fs = Math.min(19.5, (w - off - 66) / 27)
    lines.forEach((l, i) => {
      let y = 198 + i * 26.5,
        x = off + 65
      if (i === 15) rect(off, y - 13, w - off, 27, 0, '#252a32')
      mono(String(i + 1).padStart(2), off + 16, y, 15, '#717986')
      for (let tok of l.split(/('[^']+'|\b\w+\b)/g)) {
        let col = /^(import|from|export|function|const|new|for|let|return)$/.test(tok)
          ? '#d6a2dd'
          : tok.startsWith("'")
            ? '#b4cf88'
            : /^([A-Z]|\d)/.test(tok)
              ? '#efbd85'
              : /^(makeTerrain|elevation|setZ|fromBufferAttribute|computeVertexNormals)$/.test(tok)
                ? '#84c3e7'
                : '#d4dbe4'
        mono(tok, x, y, fs, col)
        x += ctx.measureText(tok).width
      }
      if (i === 15) rect(x, y - 10, 2, 20, 0, fg)
    })
    if (w > 1810) {
      let cut = w * 0.56
      rect(cut, 89, w - cut, 681, 0, '#15181d')
      rect(cut + 1, 89, w - cut - 1, 49, 0, '#23282f')
      icon('globe', cut + 31, 114, 22, gray)
      text('Terrain preview', cut + 58, 115, 18, fg, 500)
      text('localhost:5173', w - 32, 115, 16, gray, 440, 'right')
      photo(maps[1].image, cut + 1, 138, w - cut - 1, 580, 0.696, 0.47, 0.288)
      rect(cut + 1, 718, w - cut - 1, 52, 0, '#23282f')
      icon('orbit', cut + 31, 745, 21, green)
      text('Orbit', cut + 55, 745, 17, fg, 500)
      text('256 × 256     ·     Perspective', w - 32, 745, 17, gray, 450, 'right')
    }
    rect(0, 770, w, 30, 0, '#323a44')
    icon('git-branch', 20, 785, 16)
    text('main      ✓  0 errors', 37, 786, 14)
    text('Ln 16, Col 40      Spaces: 2      UTF-8      TypeScript', w - 23, 786, 14, fg, 450, 'right')
  } else if (app === 1) {
    const lines = [
      'atlas  on  main  ›  pnpm test',
      '',
      ' RUN   v3.2.1  /home/alex/Projects/atlas',
      '',
      ' ✓  tests/camera.test.ts   (8 tests)',
      ' ✓  tests/terrain.test.ts  (6 tests)',
      ' ✓  tests/water.test.ts    (4 tests)',
      '',
      ' Test Files  3 passed (3)',
      '      Tests  18 passed (18)',
      '   Duration  420ms',
      '',
      'atlas  on  main  ›  pnpm dev',
      '',
      '  VITE   ready in 148 ms',
      '',
      '  ➜  Local:   http://localhost:5173/',
      '  ➜  Network: use --host to expose',
      '',
      '^C',
      'atlas  on  main  ›  ' + s.typed,
    ]
    const f = Math.min(21, (w - 55) / 24)
    lines.forEach((l, i) => {
      let y = 130 + i * 30
      if (l.startsWith('atlas')) {
        mono('atlas', 31, y, f, '#80cfe4')
        mono('       on  main  ›', 31, y, f, green)
        mono(l.slice(20), 31 + f * 12, y, f)
      } else
        mono(
          l,
          31,
          y,
          f,
          l.includes('✓') || l.includes('passed') || i === 14 ? green : i === 16 ? '#93cce8' : '#d1d4d8',
        )
    })
    rect(32 + f * 0.602 * (20 + s.typed.length), 719, f * 0.55, f * 1.14, 1, green)
  } else if (app === 2) {
    ctx.translate(0, -s.scroll)
    rect(0, 89, w, 1300, 0, '#f7f6f0')
    let a = w * 0.066
    text('Field notes', a, 136, 28, ink, 600, 'left', 'Georgia')
    if (!narrow)
      text('Regions              Journal              About', w - a - 52, 135, 17, ink, 500, 'right')
    icon('search', w - a, 135, 21, ink)
    photo(maps[1].image, 0, 175, w, 315, 0.69, 0.478, 0.294 / s.zoom)
    text('PHYSICAL GEOGRAPHY     /     07', a, 541, 15, sub, 650)
    text('Glacial landscapes', a, 611, Math.min(w * 0.095, 74), ink, 400, 'left', 'Georgia')
    ;[
      'Ice carves deep valleys as it moves downhill. When the ice retreats,',
      'meltwater collects in the hollows left behind. In the Alps, these lakes',
      'record the changing balance between snow and summer warmth.',
    ].forEach((l, i) => text(l, a, 685 + i * 34, Math.min(23, w / 37), ink, 400, 'left', 'Georgia'))
    text('The shape of a valley', a, 861, 38, ink, 500, 'left', 'Georgia')
    photo(maps[1].image, a, 910, w * 0.87, 350, 0.796, 0.473, 0.215)
  } else if (app === 3) {
    let off = narrow ? 0 : 245
    if (off) {
      rect(0, 89, off, 711, 0, '#e8e8e6')
      ;['Recent', 'Starred', 'Home', 'Documents', 'Downloads', 'Music', 'Pictures', 'Trash'].forEach(
        (k, i) => {
          let y = 135 + i * 54
          if (i === 2) rect(12, y - 22, 220, 44, 10, '#cddde7')
          icon(
            ['clock', 'star', 'house', 'file-text', 'download', 'music', 'image', 'trash-2'][i],
            35,
            y,
            21,
            ink,
          )
          text(k, 65, y, 18, ink)
        },
      )
    }
    let cols = Math.max(2, Math.floor((w - off) / 182))
    ;[
      'atlas',
      'field-notes',
      'photos',
      'references',
      'terrain',
      'workshops',
      'Alps.jpg',
      'Garden.jpg',
      'City.jpg',
    ].forEach((k, i) => {
      let x = off + (((i % cols) + 0.5) * (w - off)) / cols + (i === 0 ? s.drag : 0),
        y = 195 + Math.floor(i / cols) * 185
      if (i === s.file) rect(x - 76, y - 74, 152, 150, 12, '#d0e3ef')
      if (i < 6) {
        rect(x - 44, y - 39, 42, 22, 6, '#7e9eaf')
        rect(x - 44, y - 30, 88, 56, 6, '#81adc8')
        rect(x - 44, y - 23, 88, 49, 6, '#a6cce3')
      } else
        photo(maps[[1, 3, 2][i - 6]].image, x - 52, y - 43, 104, 72, [0.68, 0.5, 0.6][i - 6], 0.5, 0.224)
      text(k, x, y + 51, 18, ink, 480, 'center')
    })
  } else if (app === 4) {
    let r = Math.min(w * 0.45, 429),
      x = w / 2
    photo(maps[3].image, x - r / 2, 115, r, r, 0.39, 0.4, 0.157)
    text('Light through leaves', x, 586, 30, fg, 600, 'center')
    text('Field recordings   ·   Kyoto', x, 626, 19, gray, 450, 'center')
    rect(x - r / 2, 668, r, 4, 2, '#44474d')
    rect(x - r / 2, 668, r * 0.34, 4, 2, fg)
    ;['shuffle', 'skip-back', s.music ? 'pause' : 'play', 'skip-forward', 'repeat'].forEach((k, i) =>
      icon(k, x + (i - 2) * 80, 730, i === 2 ? 39 : 25, fg),
    )
  } else if (app === 5) {
    let a = w * 0.085
    text('Monday, 28 December', a, 164, 19, sub)
    text('Alpine lakes', a, 239, Math.min(57, w * 0.11), ink, 650)
    text('Fieldwork checklist', a, 318, 27, ink, 560)
    if (s.notes) text(s.notes + '▏', a, 719, Math.min(23, w / 22), ink, 480)
    ;[
      'Plot the valley profile',
      'Label the terminal moraine',
      'Compare seasonal runoff',
      'Add field photographs',
      'Review survey notes',
    ].forEach((k, i) => {
      icon(i < 2 ? 'circle-check' : 'circle-dot', a + 13, 389 + 60 * i, 24, i < 2 ? '#37835c' : sub)
      text(k, a + 46, 389 + i * 60, Math.min(w * 0.045, 23), ink)
    })
  } else if (app === 6) {
    rect(0, 89, w, 711, 0, '#c9cbca')
    let a = w / 2 - 212
    rect(a, 119, 424, 645, 0, '#fffaf0')
    photo(maps[1].image, a + 21, 341, 382, 366, 0.758, 0.46, 0.106)
    text('Alpine', a + 15, 182, 100, ink, 500)
    text('Studies', a + 15, 271, 99, ink, 500)
    rect(a + 329, 141, 71, 71, 36, '#db602f')
    text('01   /   ENGADINE', a + 21, 733, 16, ink, 600)
    if (w > 920) {
      rect(0, 89, 64, 711, 0, '#292d30')
      ;['mouse-pointer-2', 'square', 'type', 'pencil', 'hand', 'search'].forEach((k, i) =>
        icon(k, 32, 129 + i * 59, 24),
      )
      rect(w - 201, 89, 201, 711, 0, paper)
      ;['Layers', 'Title', 'Sun', 'Mountain', 'Caption'].forEach((k, i) =>
        text(k, w - 178, 137 + i * 49, 18, ink, i ? 450 : 650),
      )
    }
  } else {
    photo(maps[2].image, 0, 89, w, 720, 0.59, 0.52, 0.26)
    rect(0, 89, w, 720, 0, '#080f1c66')
    text('NIGHT CIRCUIT', w * 0.069, 523, Math.min(w * 0.08, 87), '#fff', 800)
    text('Time trial     /     Waterfront     /     03 laps', w * 0.07, 602, 23)
    rect(w * 0.07, 666, 186, 63, 12, '#daeba8')
    icon('play', w * 0.07 + 42, 697, 27, ink)
    text('Race', w * 0.07 + 76, 697, 25, ink, 640)
  }
  ctx.restore()
  if (s.cursor) {
    let x = s.cx * w,
      y = s.cy * h
    if (s.context) {
      rect(x + 10, y, 195, 147, 14, '#24282df5')
      ;['Open', 'Copy path', 'Properties'].forEach((l, i) => text(l, x + 32, y + 28 + i * 45, 18))
    }
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 4, y + 31)
    ctx.lineTo(x + 11, y + 22)
    ctx.lineTo(x + 18, y + 34)
    ctx.lineTo(x + 24, y + 30)
    ctx.lineTo(x + 17, y + 18)
    ctx.lineTo(x + 30, y + 17)
    ctx.closePath()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#15181e'
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.fill()
  }
  ctx.restore()
}

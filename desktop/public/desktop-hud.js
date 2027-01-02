const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const label = document.querySelector('span')
const states = ['', 'Connecting', 'Listening', 'Thinking', 'Speaking', 'Mic muted']
const image = ctx.createImageData(256, 160)
window.hud.frames((status, pixels) => {
  if (!status) ctx.clearRect(0, 0, 256, 160)
  else {
    image.data.set(pixels)
    ctx.putImageData(image, 0, 0)
  }
  if (label.textContent !== states[status]) label.textContent = states[status]
})

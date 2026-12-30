import React, { useRef, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Blood from './Blood'
import { clamp, step } from './spatial.mjs'
import { ArrowUpRight, Copy, Download, Scan, RotateCcw, X } from 'lucide-react'
import { api } from './useCall'

function PhotoTools({ image, edit, reset, hide, fail, expand }) {
  const [note, setNote] = useState('')
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])
  function flash(s) {
    setNote(s)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNote(''), 1500)
  }
  return (
    <div className="photoTools">
      <Blood />
      <button
        title="Copy"
        onClick={() =>
          api
            .copy(image.id)
            .then(() => flash('Copied'))
            .catch(fail)
        }
      >
        <Copy />
      </button>
      <button
        title="Save as PNG"
        onClick={() =>
          api
            .save(image.id)
            .then((ok) => ok && flash('Saved'))
            .catch(fail)
        }
      >
        <Download />
      </button>
      <button title="Edit image" onClick={edit}>
        {note || 'Edit'} <ArrowUpRight />
      </button>
      <button title="Expand image" onClick={expand}>
        <Scan />
      </button>
      <button title="Recenter" onClick={reset}>
        <RotateCcw />
      </button>
      <button title="Put away" onClick={hide}>
        <X />
      </button>
    </div>
  )
}

// Both the optical cursor and the mouse use viewport coordinates and one grip.
function Picture({ image, selected, select, index, registry, still, edit, fail, hide }) {
  const source = useRef(),
    card = useRef(),
    drag = useRef(),
    [zoom, setZoom] = useState(false)
  const body = useRef({ x: 0, y: 0, vx: 0, vy: 0, z: 0 }).current
  const raf = useRef()
  const limits = () => {
    const el = card.current,
      area = el.parentElement
    return [Math.max(0, area.clientWidth - el.offsetWidth), Math.max(0, area.clientHeight - el.offsetHeight)]
  }
  function paint() {
    const el = card.current
    const [w, h] = limits()
    body.x = clamp(body.x, 0, w)
    body.y = clamp(body.y, 0, h)
    const angle = still ? 0 : (0.5 - body.x / (w || 1)) * 22 + clamp(body.vx / 120, -9, 9)
    el.style.transform = 'translate3d(' + body.x + 'px,' + body.y + 'px,0)'
    el.firstChild.style.transform =
      'perspective(1000px) rotateY(' +
      angle +
      'deg) rotateX(' +
      (still ? 0 : clamp(body.vy / -135, -7, 7)) +
      'deg)'
    el.querySelector('.exposure').style.translate = '0 0 ' + body.z + 'px'
  }
  function reset() {
    cancelAnimationFrame(raf.current)
    const [w, h] = limits()
    Object.assign(body, { x: w * (0.79 - index * 0.105), y: h * (0.38 + index * 0.09), vx: 0, vy: 0, z: 0 })
    paint()
  }
  const controls = {
    start(x, y, hand = false) {
      if (zoom) return false
      cancelAnimationFrame(raf.current)
      drag.current = { hand, x, y, startX: body.x, startY: body.y, last: performance.now() }
      body.vx = body.vy = 0
      select(image)
      return true
    },
    move(x, y) {
      const d = drag.current
      if (!d) return
      const now = performance.now(),
        dt = Math.max(0.008, (now - d.last) / 1000)
      const nx = d.startX + x - d.x,
        ny = d.startY + y - d.y
      // Avoid tilting or launching a held photo from movement beyond an edge.
      const [width, height] = limits()
      const dx = clamp(nx, 0, width) - body.x,
        dy = clamp(ny, 0, height) - body.y
      const blend = d.hand ? 1 - Math.exp(-dt / 0.044) : 0.62
      body.vx = clamp(body.vx + blend * (dx / dt - body.vx), -1750, 1750)
      body.vy = clamp(body.vy + blend * (dy / dt - body.vy), -1750, 1750)
      body.x += dx
      body.y += dy
      d.last = now
      paint()
    },
    end(cancel = false, releasedAt = performance.now()) {
      const d = drag.current
      if (!d) return
      drag.current = null
      let last = performance.now()
      if (cancel || still || releasedAt - d.last > 110 || Math.hypot(body.vx, body.vy) < 330) {
        body.vx = body.vy = 0
        paint()
        return
      }
      const tick = (now) => {
        const more = step(body, clamp((now - last) / 1000, 0.001, 0.032), ...limits())
        last = now
        paint()
        if (more) raf.current = requestAnimationFrame(tick)
      }
      raf.current = requestAnimationFrame(tick)
    },
  }
  useLayoutEffect(() => {
    registry.set(image.id, controls)
    return () => registry.delete(image.id)
  })
  useLayoutEffect(() => {
    reset()
    const resize = new ResizeObserver(paint)
    resize.observe(card.current.parentElement)
    resize.observe(card.current)
    return () => {
      resize.disconnect()
      cancelAnimationFrame(raf.current)
    }
  }, [image.id, still])
  return (
    <>
      <div
        ref={card}
        className={'photo ' + (selected ? 'selected' : '')}
        style={{ zIndex: selected ? 10 : 6 - index }}
        onPointerDown={() => select(image)}
      >
        <div className="glassPhoto">
          <div className="exposure">
            <img
              ref={source}
              src={image.url}
              alt="Floating image"
              draggable={false}
              data-photo={image.id}
              tabIndex={0}
              onLoad={reset}
              onDoubleClick={() => setZoom(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setZoom(true)
                if (e.key.startsWith('Arrow')) {
                  e.preventDefault()
                  select(image)
                  cancelAnimationFrame(raf.current)
                  body.x += 20 * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft'))
                  body.y += 20 * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp'))
                  paint()
                }
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.currentTarget.setPointerCapture(e.pointerId)
                controls.start(e.clientX, e.clientY)
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) controls.move(e.clientX, e.clientY)
              }}
              onPointerUp={() => controls.end()}
              onPointerCancel={() => controls.end(true)}
              onWheel={(e) => {
                body.z = clamp(body.z - e.deltaY * 0.6, -540, 125)
                paint()
              }}
            />
            <Blood kind="image" args={[+selected]} source={source} picture={image} />
          </div>
          {selected && <PhotoTools {...{ image, edit, reset, hide, fail }} expand={() => setZoom(true)} />}
        </div>
      </div>
      {zoom &&
        createPortal(
          <button className="zoom" title="Close preview" onClick={() => setZoom(false)}>
            <img src={image.url} alt="Preview" />
          </button>,
          document.body,
        )}
    </>
  )
}
export default function Stage({ c, grab, still, edit, room }) {
  const registry = useRef(new Map()).current
  const [expanded, expand] = useState(null)
  const [hidden, hide] = useState([])
  useEffect(() => {
    if (room) return
    let current
    grab.current = {
      start(x, y) {
        const id = document.elementFromPoint(x, y)?.dataset.photo
        current = id
        return registry.get(id)?.start(x, y, true)
      },
      move: (x, y) => registry.get(current)?.move(x, y),
      end: (cancel, releasedAt) => registry.get(current)?.end(cancel, releasedAt),
    }
    return () => {
      grab.current = null
    }
  }, [room])
  useEffect(() => {
    if (c.selected) hide((old) => old.filter((id) => id !== c.selected.id))
  }, [c.selected])
  if (room)
    return (
      <div className="stage roomStage">
        {c.selected && (
          <PhotoTools
            key={c.selected.id}
            image={c.selected}
            edit={edit}
            fail={c.fail}
            reset={() => room.reset()}
            expand={() => expand(c.selected)}
            hide={() => {
              room.remove(c.selected.id)
              c.setSelected(c.images.findLast((im) => room.cards.has(im.id)) || null)
            }}
          />
        )}
        {expanded &&
          createPortal(
            <button className="zoom" title="Close preview" onClick={() => expand(null)}>
              <img src={expanded.url} alt="Preview" />
            </button>,
            document.body,
          )}
      </div>
    )
  const list = c.images.filter((i) => !hidden.includes(i.id)).reverse()
  return (
    <div className="stage">
      {list.map((image, index) => (
        <Picture
          key={image.id}
          {...{ image, index, registry, still, edit }}
          select={c.setSelected}
          selected={c.selected === image}
          fail={c.fail}
          hide={() => {
            hide([...hidden, image.id])
            c.setSelected(list.find((i) => i !== image) || null)
          }}
        />
      ))}
    </div>
  )
}

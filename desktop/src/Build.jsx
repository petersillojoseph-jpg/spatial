import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowUp, AudioLines, Check, Code2, Crosshair, FolderOpen, Hand, Menu, MicOff, PhoneOff,
  RefreshCw, Search, Square, X } from 'lucide-react'
import { api, describe } from './useCall'
import { diffLines } from './buildDiff.mjs'
import './build.css'

const range = (a, b) => ({ start: Math.min(a, b), end: Math.max(a, b) })
const lines = ({ start, end }) => start === end ? 'Line ' + start : 'Lines ' + start + '–' + end
const leaf = path => path.split(/[\\/]/).filter(Boolean).at(-1)
const lineHeight = 32

// A light lexical tint, with no parser, plugins or evaluation. Keep very long
// generated lines as a single text node instead of building thousands of spans.
const Code = React.memo(function Code({text}) {
  if (text.length > 2048) return <code>{text}</code>
  const parts = text.split(/(\/\/.*|"[^"]*"|'[^']*'|\b(?:import|export|from|const|let|var|function|class|extends|return|if|else|for|of|while|async|await|def|fn|pub|struct|use|int|void|number|boolean|string|true|false|null|\d+(?:\.\d+)?)\b)/g)
  return <code>{parts.map((part,i) => {
    if (!(i%2)) return part
    const tone = part.startsWith('//') ? 'comment' : /^['"\d]/.test(part) ? 'value' : 'keyword'
    return <span key={i} className={tone}>{part}</span>
  })}</code>
})

// Only mount the visible rows and a small gutter. Text always goes through
// React's text nodes, including HTML, shell scripts and arbitrary filenames.
function Source({ file, comparison, target, pick, grab, locked }) {
  const box = useRef(null), drag = useRef(null), anchor = useRef(1)
  const [preview, show] = useState(null)
  const [view, setView] = useState({start:0, count:36})
  const source = useMemo(() => file.text ? file.text.replaceAll('\r\n','\n').split('\n') : [], [file.text])
  const rows = comparison ? file.diff : source
  const selected = preview || target
  const handlers = useRef(null)

  function lineAt(x, y) {
    const row = document.elementFromPoint(x, y)?.closest('[data-line]')
    return row && box.current?.contains(row) ? Number(row.dataset.line) : null
  }
  function begin(x, y, owner, extend = false) {
    const line = lineAt(x,y)
    if (!line || drag.current || comparison || locked) return false
    const from = extend && target ? anchor.current : line
    drag.current = {owner, from, line}
    show(range(from, line))
    return true
  }
  function move(x, y, owner) {
    const d = drag.current
    if (d?.owner !== owner) return
    const next = lineAt(x, y)
    if (next === d.line) return
    d.line = next
    show(next ? range(d.from, next) : null)
  }
  function end(cancel, owner) {
    const d = drag.current
    if (d?.owner !== owner) return
    drag.current = null
    show(null)
    if (cancel || !d.line || locked) return
    anchor.current = d.from
    pick(range(d.from,d.line))
  }
  handlers.current = {begin,move,end}
  useLayoutEffect(() => {
    const bridge = {
      start: (x,y) => handlers.current.begin(x,y,'hand'),
      move: (x,y) => handlers.current.move(x,y,'hand'),
      end: cancel => handlers.current.end(cancel,'hand'),
      resetPinches: () => handlers.current.end(true,'hand'),
    }
    grab.current = bridge
    return () => {
      drag.current = null
      if (grab.current === bridge) grab.current = null
    }
  }, [grab])
  function visible() {
    const el = box.current
    const start = Math.max(0, Math.floor(el.scrollTop / lineHeight) - 6)
    const count = Math.ceil(el.clientHeight / lineHeight) + 14
    setView(v => v.start === start && v.count === count ? v : {start, count})
  }
  useLayoutEffect(() => {
    // Keep the keyboard anchor when comparing revisions. A pointer or hand
    // that was still moving when the view changed must release without a commit.
    drag.current = null
    show(null)
    const el = box.current
    const observer = new ResizeObserver(visible)
    observer.observe(el)
    const at = comparison ? rows.findIndex(r => r.type !== 'same') : (target?.start || 1) - 1
    el.scrollTop = Math.max(0, at - 3) * lineHeight
    visible()
    return () => observer.disconnect()
  }, [comparison])
  function navigate(e) {
    if (comparison || locked || !rows.length || drag.current || e.ctrlKey || e.metaKey || e.altKey) return
    const current = selected ? (anchor.current === selected.start ? selected.end : selected.start) : 1
    const next = {ArrowUp:current-1, ArrowDown:current+1, Home:1, End:rows.length, Enter:current}[e.key]
    if (next === undefined) return
    e.preventDefault()
    const line = Math.min(rows.length,Math.max(1,next))
    if (!e.shiftKey) anchor.current = line
    else if (!selected) anchor.current = 1
    pick(range(anchor.current,line))
    const el = box.current
    if (line * lineHeight > el.scrollTop + el.clientHeight) el.scrollTop = line * lineHeight - el.clientHeight
    if ((line-1)*lineHeight < el.scrollTop) el.scrollTop = (line-1)*lineHeight
  }
  return <div ref={box} className="build-lines" tabIndex={0} onKeyDown={navigate} onScroll={visible}
    role="region" aria-label={comparison ? 'File changes' : 'Source lines. Use arrows and Shift to select a range.'}
    onPointerDown={e => {
      if (e.button === 0 && begin(e.clientX,e.clientY,e.pointerId,e.shiftKey))
        e.currentTarget.setPointerCapture(e.pointerId)
    }}
    onPointerMove={e => move(e.clientX,e.clientY,e.pointerId)}
    onPointerUp={e => { move(e.clientX,e.clientY,e.pointerId); end(false,e.pointerId) }}
    onLostPointerCapture={e => end(true,e.pointerId)}
    onPointerCancel={e => end(true,e.pointerId)}>
    {!rows.length && <p>{comparison ? 'No changes since opening this file.' : 'Empty file'}</p>}
    <div className="build-scroll" style={{height:rows.length*lineHeight}}>
      {rows.slice(view.start,view.start+view.count).map((row,i) => {
        const line = i+view.start+1
        const chosen = !comparison && selected && line >= selected.start && line <= selected.end
        const type = comparison ? row.type : chosen ? 'chosen' : ''
        return <div className={'build-line '+type} key={line} data-line={comparison ? undefined : line}
          style={{top:(line-1)*lineHeight, height:lineHeight}}>
          {comparison && <span>{row.oldLine}</span>}
          <span>{comparison ? row.newLine : line}</span>
          {comparison && <b>{type==='add'?'+':type==='remove'?'−':' '}</b>}
          <Code text={comparison ? row.text : row}/>
        </div>
      })}
    </div>
  </div>
}

export default function Build({c, grab, close, act, disabled, voiceTitle}) {
  const [project,setProject] = useState({folder:'',files:[]})
  const [query,filter] = useState(''), [drawer,toggle] = useState(null)
  const [file,setFile] = useState(null), [comparison,compare] = useState(false)
  const [target,setTarget] = useState(null), [draft,write] = useState('')
  const [message,note] = useState(''), [syncing,sync] = useState(false)
  const [loading,load] = useState(false), [sending,send] = useState(false)
  const read = useRef(0), focus = useRef(0), mounted = useRef(false)
  const busy = !!(c.pending || c.work)
  const previous = useRef(busy), stopping = useRef(false)
  const visible = useMemo(() => project.files.filter(f => f.toLowerCase().includes(query.toLowerCase())), [query,project])
  const caption = c.history.at(-1)

  // A preview drag is local. Only an explicit release or keyboard selection
  // sends the file identity and range to the current and next voice session.
  async function pick(selection) {
    const token = ++focus.current
    const next = selection && {path:file.path, revision:file.revision, ...selection}
    setTarget(next)
    sync(true)
    note('')
    try {
      await api.buildFocus(next)
    } catch (e) {
      if (token !== focus.current) return
      setTarget(null)
      note(describe(e))
      if (next) await api.buildFocus(null).catch(c.fail)
    } finally {
      if (token === focus.current) sync(false)
    }
  }
  async function refresh(path = file?.path, list = true, afterTask = false) {
    const token = ++read.current
    const stopped = afterTask && stopping.current
    stopping.current = false
    const same = path && path === file?.path
    load(true)
    note('')
    if (!same) {
      if (target) pick(null)
      compare(false)
      setFile(null)
    }
    try {
      if (list) {
        const index = await api.buildFiles()
        if (read.current !== token) return
        setProject(index)
        if (path && !index.files.includes(path) && !index.truncated) throw Error('File no longer available.')
      }
      if (!path) return
      const next = await api.buildRead(path)
      if (read.current !== token) return
      if (same && next.revision === file.revision) {
        note(stopped ? 'Task stopped · File unchanged' : afterTask ? 'File unchanged' : list ? 'Up to date' : '')
        return
      }
      if (same) {
        if (target) pick(null)
        const diff = await diffLines(file.text,next.text)
        if (read.current !== token) return
        setFile({path,...next,diff})
        compare(true)
        note(stopped ? 'Task stopped · Review changes' : afterTask ? 'Updated after task' : 'File changed on disk')
      } else setFile({path,...next,diff:[]})
    } catch (e) {
      if (read.current !== token) return
      if (target) pick(null)
      setFile(null)
      note(describe(e))
    } finally {
      if (read.current === token) load(false)
    }
  }
  useLayoutEffect(() => {
    mounted.current = true
    refresh()
    return () => {
      mounted.current = false
      ++read.current
      ++focus.current
      api.buildFocus(null).catch(c.fail)
    }
  }, [])
  useEffect(() => {
    if (previous.current && !busy) refresh(file?.path,true,true)
    previous.current = busy
  }, [busy])
  useEffect(() => {
    // Session revalidates the range on voice start. Check the open file once
    // so a rejected target cannot remain highlighted as active in the viewer.
    if (c.state === 'live' && target && !loading && !busy) refresh(target.path, false)
  }, [c.state])
  async function submit(e) {
    e.preventDefault()
    if (!c.connected || !c.effort || !draft.trim() || sending || busy || syncing || loading) return
    send(true)
    try {
      if (file) {
        const latest = await api.buildRead(file.path)
        if (!mounted.current) return
        if (latest.revision !== file.revision) {
          await refresh()
          return
        }
      }
      const context = target ? target.path + ' · ' + lines(target) + '\n' : ''
      if (await c.submit(context + draft.trim())) write('')
    } catch (e) {
      if (!mounted.current) return
      if (target) pick(null)
      note(describe(e))
    } finally { send(false) }
  }
  const choose = async () => {
    try {
      const folder = await api.folder()
      if (folder != null) c.setFolder(folder)
    } catch (e) { c.fail(e) }
  }
  const locked = busy || sending || loading
  const stop = () => {
    stopping.current = true
    api.stop().catch(e => { stopping.current = false; c.fail(e) })
  }
  const hands = () => {
    if (!c.hand && /camera/i.test(c.error)) c.setError('')
    c.setHand(!c.hand)
  }
  return <div className="build-view">
    <section className="build-panel" aria-label="Build">
      <div className="build-bar">
        <button id="build-files" aria-label="Toggle files" onClick={() => toggle(v => !(v ?? innerWidth>930))}><Menu /></button>
        <button id="build-folder" onClick={choose} disabled={locked || c.active} title={project.folder || 'Choose folder'}>
          <FolderOpen /><strong>{leaf(project.folder) || 'Choose folder'}</strong>
        </button>
        <button id="build-source" aria-pressed={!comparison} onClick={() => compare(false)}>Source</button>
        <button id="build-changes" aria-pressed={comparison} onClick={() => compare(true)}>Changes</button>
        <button id="build-refresh" disabled={locked} onClick={() => refresh()} title="Refresh files" aria-label="Refresh files"><RefreshCw /></button>
        <button id="close-build" onClick={close} title="Close Build (Esc)" aria-label="Close Build"><X /></button>
      </div>
      <div className="build-content" data-drawer={drawer ?? undefined}>
        <aside className="build-files">
          <label><Search/><input id="build-filter" placeholder="Find a file" aria-label="Filter project files" value={query} onChange={e=>filter(e.target.value)} /></label>
          <div>
            {visible.map(path => <button key={path} data-file={path} disabled={locked} title={path}
              aria-pressed={file?.path === path} onClick={() => { refresh(path,false); if (innerWidth<=930) toggle(false) }}>
              <Code2/><span>{leaf(path)}{path!==leaf(path) && <small>{path.slice(0,-leaf(path).length-1)}</small>}</span>
            </button>)}
            {!loading && !visible.length && <p>{query ? 'No matches' : 'No source files found'}</p>}
            {project.truncated && <p>Showing a limited file list.</p>}
          </div>
        </aside>
        {file ? <Source key={file.path + file.revision} {...{file,comparison,target,grab,pick,locked}} /> :
          <div className="build-empty"><Code2/><strong>{loading ? 'Opening project…' : 'Select a file'}</strong>
            <button onClick={() => toggle(true)}>Browse project files</button>
            <button disabled={locked || c.active} onClick={choose}>Choose another folder</button>
          </div>}
      </div>
      {c.error && <div className="build-warning" role="alert">
        <span>{c.error}</span>
        <button title="Dismiss" aria-label="Dismiss" onClick={()=>c.setError('')}><X/></button>
      </div>}
      <div className="build-target" id="build-target" role="status">
        {syncing ? <RefreshCw/> : target ? <Check/> : <Crosshair/>}
        <strong title={file?.path}>{file?.path || 'Build'}</strong>
        {target && <span>{lines(target)}</span>}
        <span className="build-note" title={message}>{syncing ? 'Updating…' : c.work || message || (target ? 'Voice target set' : comparison ? 'Compared with previous file' : 'Select lines for voice or text')}</span>
        {target && <button id="build-clear" onClick={() => pick(null)} disabled={sending}>Clear <X/></button>}
      </div>
      <form className="build-ask" onSubmit={submit}>
        <input id="build-instruction" placeholder="Describe a change or use your voice…" value={draft}
          maxLength={15000} aria-label="Build instruction" onChange={e => write(e.target.value)} disabled={sending}/>
        {c.work ? <button id="build-stop" type="button" onClick={stop}><Square/> Stop</button> :
          <button id="build-send" disabled={!c.connected || !c.effort || !draft.trim() || locked || syncing}>Send <ArrowUp/></button>}
      </form>
    </section>
    <div className="build-actions">
      <button id="build-hand" aria-pressed={c.hand} onClick={hands}><Hand/>{c.hand ? 'Hands on' : 'Hands off'}</button>
      <span>{c.hand ? 'Point, pinch and drag to select. Release, then point before opening your palm for voice.' : 'Drag to select lines or use Shift and the arrow keys.'}</span>
      {c.active && <button aria-label={c.muted?'Unmute':'Mute'} onClick={c.mute}><MicOff/></button>}
      <button id="build-voice" disabled={disabled || syncing} onClick={act}>{c.active ? <PhoneOff/> : <AudioLines/>}{voiceTitle}</button>
    </div>
    {caption?.text && <p className="build-caption">{caption.text.slice(-210)}</p>}
  </div>
}

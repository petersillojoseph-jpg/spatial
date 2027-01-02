import React from 'react'
import { Check, FlipHorizontal2, RefreshCw } from 'lucide-react'
import { maxCameras } from './cameraInput.mjs'
import './cameras.css'

export default function CameraChoices({ c, devices }) {
  const list = c.cameras || []
  const live = c.cameraStatus
  const known = new Map(devices.filter(d => d.kind === 'videoinput' && d.deviceId)
    .map((d,i) => [d.deviceId, d.label || 'Camera ' + (i+1)]))
  for (const [i, d] of list.entries()) if (!known.has(d.id)) {
    known.set(d.id, live.find(s=>s.id===d.id)?.label || 'Saved camera ' + (i+1))
  }

  function pick(id) {
    const has = list.some(d=>d.id===id)
    if (has ? list.length <= 1 : list.length >= maxCameras) return
    c.selectCameras(has ? list.filter(d=>d.id!==id) : [...list,{id,mirrored:true}])
  }
  const mirror = id => c.selectCameras(list.map(d=>d.id===id ? {...d,mirrored:!d.mirrored} : d))
  const retry = live.some(s=>['Busy','Missing','Denied','Error'].includes(s.state))
  const current = c.cameras && !list.length
  return (
    <section id="hand-cameras" aria-label="Hand tracking cameras">
      <div className="camera-title">
        <small>Cameras</small>
        {retry && <button id="camera-retry" onClick={c.retryCameras}><RefreshCw/> Retry</button>}
        <button id="camera-default" aria-pressed={!!current}
          onClick={()=>c.selectCameras([])}>{current && <Check/>} System default</button>
      </div>
      <div className="camera-list">
        {[...known].map(([id, label])=>{
          const i = list.findIndex(d=>d.id===id)
          const on = i >= 0
          const entry = live.find(s=>s.id===id)
          const state = c.activeCamera === id ? 'Tracking' : entry?.state
          const disabled = on ? list.length === 1 : list.length === maxCameras
          const description = on ? 'Camera '+ (i+1) + ' · ' + (state || 'Selected') :
            disabled ? 'Three cameras selected' : 'Add camera'
          return (
            <div className="camera-row" key={id} data-active={state==='Tracking'} data-state={state}>
              <button className="camera-pick" aria-label={label} aria-pressed={on}
                aria-disabled={disabled} title={disabled && on ? 'Choose a different camera or System default first' : label}
                onClick={()=>pick(id)}>
                <i>{on && <Check/>}</i>
                <span><b>{label}</b><em>{description}</em></span>
              </button>
              {on && <button className="camera-mirror" aria-label={'Mirror ' + label}
                title="Reverse horizontal pointer movement" aria-pressed={list[i].mirrored}
                onClick={()=>mirror(id)}><FlipHorizontal2/> Mirror</button>}
            </div>
          )
        })}
      </div>
      <p>{!c.cameras ? 'Choose System default or select cameras to reset unavailable preferences.' :
        !known.size ? 'Enable camera gestures to list available cameras. Check the system camera permission if none appear.' :
        current ? 'Uses one system camera. Choose up to three cameras to switch automatically as your hand moves.' :
        'Only selected cameras open. The first to see your hand controls the pointer. Point briefly after switching views to resume gestures.'}</p>
      <p>Open palm starts voice. A fist ends it. Pinch and drag to select or move. Tracking stays local. Camera choices and the on/off setting persist across launches.</p>
    </section>
  )
}

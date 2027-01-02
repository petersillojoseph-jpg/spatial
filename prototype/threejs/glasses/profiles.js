// Only display preferences and monitor indices live in storage. In particular,
// changing profiles never touches app contents, assistant state or device APIs.
const key = 'desk.profiles.v1'
export const defaults = [
  { name:'Coding', position:1, mode:'code', curve:35, distance:100, gap:2, text:100, light:true, match:true, intensity:55, overlay:false },
  { name:'Study', position:0, mode:'focus', curve:0, distance:100, gap:4, text:115, light:true, match:true, intensity:32, overlay:false },
  { name:'Entertainment', position:2, mode:'cinema', curve:100, distance:110, gap:6, text:100, light:true, match:true, intensity:80, overlay:false },
]
const limits = { position:[0,2], curve:[0,100], distance:[100,150], gap:[1,12], text:[85,130], intensity:[0,100] }
function validated(base, source) {
  const result = { ...base }
  if (!source || typeof source !== 'object') return result
  for (const [field, [min, max]] of Object.entries(limits)) {
    const value = source[field]
    if (Number.isInteger(value) && value >= min && value <= max) result[field] = value
  }
  if (['code','focus','cinema'].includes(source.mode)) result.mode = source.mode
  for (const field of ['light','match','overlay']) {
    if (typeof source[field] === 'boolean') result[field] = source[field]
  }
  return result
}

export function openProfiles() {
  let state, persistent = true
  try {
    state = JSON.parse(localStorage.getItem(key))
  } catch (error) {
    if (!(error instanceof SyntaxError)) persistent = false
  }
  const rows = defaults.map((base, i) => validated(base, state?.rows?.[i]))
  let index = [0,1,2].includes(state?.index) ? state.index : 0
  return {
    get current() { return rows[index] },
    get index() { return index },
    get persistent() { return persistent },
    select(i) { if (rows[i]) index = i },
    reset() { rows[index] = { ...defaults[index] } },
    save() {
      try {
        localStorage.setItem(key, JSON.stringify({index, rows}))
        persistent = true
      } catch { persistent = false }
    },
  }
}

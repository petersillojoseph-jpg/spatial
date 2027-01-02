// Offline distribution of the exact same preview as /glasses/. Embed modules
// and images so a file URL never has to fetch a neighbouring file or use CORS.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'

const source = new URL('../prototype/threejs/glasses/', import.meta.url)
const output = new URL('../build/', import.meta.url)
const read = (path) => readFileSync(new URL(path, source), 'utf8')
const uri = (type, bytes) => 'data:' + type + ';base64,' + bytes.toString('base64')
const asset = (path, type) => uri(type, readFileSync(path))

function moduleText(file) {
  return read(file).replace(/new URL\('([.\w/]+\.wasm)',\s*import\.meta\.url\)/g, (_, path) =>
    JSON.stringify(asset(new URL(path, new URL(file, source)), 'application/wasm')))
}
const entry = moduleText('./desk.js').replace(/^import (.+?) from '(.+?)'$/gm, (_, names, path) =>
  'import ' + names + ' from "' + uri('text/javascript', Buffer.from(moduleText(path))) + '"')
const styles = ['apps.css', 'desk.css'].map(read).join('\n')
  .replace(/url\(['"]?(\.\/[\w.-]+\.jpg)['"]?\)/g, (_, path) =>
    'url("' + asset(new URL(path, source), 'image/jpeg') + '")')
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="\.\/apps.css">\s*<link rel="stylesheet" href="\.\/desk.css">/, () => '<style>\n' + styles + '</style>')
  .replace('<script type="module" src="./desk.js"></script>', () => '<script type="module">\n' + entry + '</script>')

if (/import\.meta\.url|(?:href|src)="\.\//.test(html)) throw Error('An external reference remains in the preview')
mkdirSync(output, { recursive: true })
writeFileSync(new URL('Spatial-Mac.html', output), html)
console.log('Open build/Spatial-Mac.html in a WebGL 2 browser.')

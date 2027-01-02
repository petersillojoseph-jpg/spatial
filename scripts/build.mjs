import { cp, mkdir, readdir, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const destination = join(root, 'dist')
const source = join(root, 'prototype', 'threejs')
const files = ['index.html', 'assets', 'animations', 'environments', 'shaders', 'src', 'glasses']
await mkdir(destination, { recursive: true })
// Preserve previous output containing retired or manually added files outside the served tree.
const expected = new Set(files)
for (const part of files.slice(1)) {
  for (const name of await readdir(join(source, part), { recursive: true })) expected.add(join(part, name))
}
for (const file of await readdir(destination, { recursive: true })) {
  if (!expected.has(file) && !file.endsWith('.DS_Store')) {
    await mkdir(join(root, 'build'), { recursive: true })
    await rename(destination, join(root, 'build', 'previous-' + Date.now()))
    await mkdir(destination)
    break
  }
}
for (const file of files)
  await cp(join(source, file), join(destination, file), {
    recursive: true,
    filter: (path) => !path.endsWith('.DS_Store'),
  })
console.log('Static site ready in dist/')

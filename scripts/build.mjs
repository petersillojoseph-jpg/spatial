import { cp, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const destination = join(root, 'dist')
await mkdir(destination, { recursive: true })
const files = ['index.html', 'assets', 'animations', 'environments', 'shaders', 'src']
for (const file of files)
  await cp(join(root, 'prototype', 'threejs', file), join(destination, file), { recursive: true })
console.log('Static site ready in dist/')

import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

// Dropbox, backup tools and editors can touch a file without changing it.
// Vite treats every change event as an edit and reloads the whole page, which
// rebuilds the city mid-drive. Pass a change through only when the bytes differ.
function ignoreUnchangedFiles() {
  const hashes = new Map()
  const digest = file => {
    try {
      return createHash('sha1').update(readFileSync(file)).digest('hex')
    } catch {
      return null
    }
  }
  const prime = path => {
    let info
    try {
      info = statSync(path)
    } catch {
      return
    }
    if (info.isDirectory()) for (const name of readdirSync(path)) prime(join(path, name))
    else hashes.set(resolve(path), digest(path))
  }
  return {
    name: 'mayhem-ignore-unchanged-files',
    apply: 'serve',
    configureServer(server) {
      for (const path of ['src', 'index.html']) prime(resolve(server.config.root, path))
      const watcher = server.watcher
      const emit = watcher.emit.bind(watcher)
      watcher.emit = (event, file, ...rest) => {
        if (event === 'change' && typeof file === 'string') {
          const path = resolve(file)
          const next = digest(path)
          if (next && hashes.get(path) === next) return true
          hashes.set(path, next)
        }
        return emit(event, file, ...rest)
      }
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [ignoreUnchangedFiles()],
  server: { port: 5184, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5186, strictPort: true, host: '127.0.0.1' },
  build: {
    target: 'es2022',
    assetsInlineLimit: 65536,
    // Rapier compat includes its WASM payload. The offline release is self-contained.
    chunkSizeWarningLimit: 3600,
    modulePreload: false,
  },
})

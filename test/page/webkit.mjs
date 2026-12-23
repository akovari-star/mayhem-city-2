// Builds test/page/webkit.swift on demand and runs scripts in it.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const work = join(tmpdir(), 'mayhem-city-2-webkit')
const source = 'test/page/webkit.swift',
  runner = join(work, 'webkit')
function build() {
  mkdirSync(work, { recursive: true })
  if (!existsSync(runner) || statSync(runner).mtimeMs < statSync(source).mtimeMs)
    execFileSync('swiftc', ['-O', '-swift-version', '5', '-o', runner, source], { stdio: 'inherit' })
}
export const forget = store => execFileSync(runner, ['--forget', store], { stdio: 'inherit' })
export function webkit(name, url, { setup = '', scripts, flags = [] }) {
  build()
  const [first, ...rest] = [setup, ...scripts].map((text, i) => {
    const file = join(work, name + '-' + i + '.js')
    writeFileSync(file, text)
    return file
  })
  return new Promise(done => {
    const child = spawn(runner, [url, '852', '393', first, ...rest, ...flags])
    let out = ''
    child.stdout.on('data', d => (out += d))
    child.stderr.on('data', d => (out += d))
    child.on('close', code => done({ name, code, out }))
  })
}

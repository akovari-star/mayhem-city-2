import { chromium } from 'playwright'
import { dirname, join, relative, resolve } from 'node:path'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'

export function shotPath(name) {
  const directory = resolve('test-results')
  mkdirSync(directory, { recursive: true })
  return join(directory, 'mc-' + name + '.jpg')
}

export function browserBinary() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH
  const expected = chromium.executablePath()
  if (existsSync(expected)) return expected
  // A local Playwright installation may already have the full browser from
  // a newer release. Prefer it to a headless shell for GPU tests.
  let dir = dirname(expected)
  while (dirname(dir) !== dir) {
    if (/[/\\]chromium-\d+$/.test(dir) && existsSync(dirname(dir))) {
      const suffix = relative(dir, expected)
      const versions = readdirSync(dirname(dir))
        .filter(n => /^chromium-\d+$/.test(n))
        .sort()
        .reverse()
      return versions.map(v => join(dirname(dir), v, suffix)).find(p => existsSync(p))
    }
    dir = dirname(dir)
  }
}
export async function launch() {
  return chromium.launch({
    executablePath: browserBinary(),
    headless: true,
    args:
      process.env.NATIVE === '1'
        ? []
        : [
            '--enable-unsafe-webgpu',
            '--enable-unsafe-swiftshader',
            '--disable-background-timer-throttling',
            '--disable-renderer-backgrounding',
          ],
  })
}

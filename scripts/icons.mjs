// Draws the app icons in public/ from the page's own icon. Run it again only
// when the icon changes. Maskable and Apple icons fill the whole square,
// because the system rounds the corners itself.
import { launch } from '../test/browser.mjs'
const mark = 'M6 51L14 12H26L31 31L44 12H57L49 51H38L42 34L29 50L23 34L19 51Z'
const svg = (radius, scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" style="display:block;width:100vw;height:100vh">
  <rect width="64" height="64" rx="${radius}" fill="#ffbd14"/>
  <path transform="translate(32 32) scale(${scale}) translate(-31.5 -31.5)" d="${mark}" fill="#121212"/></svg>`
const browser = await launch()
for (const [name, size, radius, scale] of [
  ['icon-192', 192, 13, 1],
  ['icon-512', 512, 13, 1],
  ['icon-maskable-512', 512, 0, 0.8],
  ['icon-180', 180, 0, 0.9],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent('<body style="margin:0">' + svg(radius, scale))
  await page.screenshot({ path: 'public/' + name + '.png', omitBackground: true })
  await page.close()
}
await browser.close()

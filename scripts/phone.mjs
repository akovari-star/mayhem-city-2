// Serves the built game over https on the local network, so that a phone on the
// same Wi-Fi can open it. Browsers give tilt data only to https pages. The
// certificate is self-signed: the phone shows a warning once.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from 'vite'
// One address only: never a VPN or a virtual machine's network. ADDRESS picks
// another one if the phone is on a different network.
const virtual = /^(utun|tun|tap|ppp|ipsec|wg|bridge|vmnet|vnic|awdl|llw)/
const addresses = Object.entries(networkInterfaces())
  .filter(([name]) => !virtual.test(name))
  .flatMap(([, list]) => list)
  .filter(a => a.family === 'IPv4' && !a.internal)
  .map(a => a.address)
const host = process.env.ADDRESS || addresses[0]
if (!host) {
  console.error('No local network found. Connect this computer to the Wi-Fi of the phone.')
  process.exit(1)
}
const names = 'IP:' + host
// Outside the project, so that Dropbox and git never see the private key.
const folder = join(tmpdir(), 'mayhem-city-2-https')
const [key, cert, issued] = ['key.pem', 'cert.pem', 'names.txt'].map(f => join(folder, f))
if (!existsSync(cert) || !existsSync(issued) || readFileSync(issued, 'utf8') !== names) {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '365',
      '-subj',
      '/CN=MAYHEM CITY 2 local',
    ].concat(
      ['-addext', 'subjectAltName=DNS:localhost,' + names, '-addext', 'extendedKeyUsage=serverAuth'],
      ['-keyout', key, '-out', cert]
    ),
    { stdio: 'pipe' }
  )
  writeFileSync(issued, names)
}
const server = await preview({
  preview: {
    host,
    port: 5187,
    strictPort: true,
    https: { key: readFileSync(key), cert: readFileSync(cert) },
  },
})
console.log('MAYHEM CITY 2, https. Open on the phone:')
console.log('  https://' + host + ':5187/')
if (addresses.length > 1)
  console.log('Other networks (ADDRESS=...): ' + addresses.filter(a => a !== host).join(', '))
console.log('Stop with Ctrl+C.')
process.on('SIGINT', () => server.close().then(() => process.exit()))

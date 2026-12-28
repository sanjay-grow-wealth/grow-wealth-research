import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import * as webpush from 'web-push'
import { password, random } from '../lib/server/security.mjs'
if (existsSync('.env'))
  throw Error('Existing .env preserved. Configure it directly or back it up outside the project first.')
const rl = createInterface({ input: process.stdin, output: process.stdout })
const email = (await rl.question('Private sign-in email for Sanjay Gupta > ')).trim().toLowerCase()
rl.close()
if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/.test(email)) throw Error('Enter a valid email.')
const pair = webpush.generateVAPIDKeys(),
  pass = random().slice(0, 28)
const values = {
  ADMIN_EMAIL: email,
  ADMIN_PASSWORD_HASH: await password(pass),
  AUTH_SECRET: random(),
  CRON_SECRET: random(),
  VAPID_PUBLIC_KEY: pair.publicKey,
  VAPID_PRIVATE_KEY: pair.privateKey,
  VAPID_SUBJECT: 'mailto:' + email,
}
const file = readFileSync('.env.example', 'utf8').replace(/^([A-Z_]+)=$/gm, (l, k) =>
  values[k] ? k + '=' + values[k] : l,
)
writeFileSync('.env', file, { flag: 'wx', mode: 0o600 })
console.log('Owner only. Save this password in a password manager before closing this terminal.')
console.log('One-time display of password', pass)
console.log('.env created. Set the site URL and keep this file private. See GODADDY.md.')

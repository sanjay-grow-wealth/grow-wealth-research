import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { Secret } from 'otpauth'
import QRCode from 'qrcode'
import * as webpush from 'web-push'
import { password, totp, random } from '../lib/server/security.mjs'
if (existsSync('.env'))
  throw Error('Existing .env preserved. Configure it directly or back it up outside the project first.')
const rl = createInterface({ input: process.stdin, output: process.stdout })
const email = (await rl.question('Private sign-in email for Sanjay Gupta > ')).trim().toLowerCase()
rl.close()
if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/.test(email)) throw Error('Enter a valid email.')
const secret = new Secret({ size: 20 }).base32,
  pair = webpush.generateVAPIDKeys(),
  pass = random().slice(0, 28)
const values = {
  ADMIN_EMAIL: email,
  ADMIN_PASSWORD_HASH: await password(pass),
  ADMIN_TOTP_SECRET: secret,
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
console.log(
  'Owner only. Store the password in a password manager and add this QR to an authenticator app.',
)
console.log(await QRCode.toString(totp(email, secret).toString(), { type: 'terminal', small: true }))
console.log(
  'Manual authenticator key',
  secret,
  '\nOne-time display of password',
  pass,
  '\n.env created. Add database credentials and set APP_URL. Keep this terminal private.',
)

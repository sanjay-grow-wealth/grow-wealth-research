import nodemailer from 'nodemailer'
import { sendNotification } from 'web-push'
import { check, digest, origin, random } from './security.mjs'
import { inTransaction, rows } from './database.mjs'

const env = process.env
export function capabilities() {
  return {
    smtp: !!(env.SMTP_HOST && env.SMTP_FROM && env.SMTP_USER && env.SMTP_PASS),
    push: env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT ? env.VAPID_PUBLIC_KEY : '',
    sms: false,
  }
}
export async function email({ to, subject, text }) {
  check(capabilities().smtp, 'No mail service configured.')
  const port = Number(env.SMTP_PORT || 587)
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: true,
    connectionTimeout: 7000,
    greetingTimeout: 7000,
    socketTimeout: 10000,
    disableFileAccess: true,
    disableUrlAccess: true,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  })
  const sent = await transport.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text: text + '\n\nGrow Wealth Research\n' + origin() + '/login',
  })
  if (!sent.accepted?.length) throw Error('SMTP refused')
  return sent.messageId
}
export function safeEndpoint(endpoint) {
  try {
    const u = new URL(endpoint)
    return (
      u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      !u.password &&
      u.href === endpoint &&
      endpoint.length <= 3000 &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com)$/.test(
        u.hostname,
      )
    )
  } catch {
    return false
  }
}
export async function device(c, user, p) {
  const sub = p.subscription
  if (sub) {
    check(
      capabilities().push &&
        safeEndpoint(sub.endpoint) &&
        /^[a-zA-Z0-9_-]{87}$/.test(sub.keys?.p256dh) &&
        /^[a-zA-Z0-9_-]{22}$/.test(sub.keys?.auth),
      'Unable to register this push service.',
    )
    const id = digest(sub.endpoint)
    const [count] = await rows(c, 'SELECT COUNT(*) AS n FROM gwr_devices WHERE uid=? AND id<>?', [
      user.id,
      id,
    ])
    check(count.n < 8, 'Maximum devices reached. Disable an older device.')
    await c.execute(
      'INSERT INTO gwr_devices(id,uid,payload) VALUES (?,?,?) ON DUPLICATE KEY UPDATE uid=VALUES(uid),payload=VALUES(payload)',
      [
        id,
        user.id,
        JSON.stringify({
          endpoint: sub.endpoint,
          keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        }),
      ],
    )
  } else {
    check(typeof p.endpoint === 'string', 'Missing browser subscription.')
    await c.execute('DELETE FROM gwr_devices WHERE uid=? AND id=?', [user.id, digest(p.endpoint)])
  }
  user.push = !!(await rows(c, 'SELECT id FROM gwr_devices WHERE uid=? LIMIT 1', [user.id])).length
}
const decode = (v) => (typeof v === 'string' ? JSON.parse(v) : v)
async function webPush(uid) {
  const list = await inTransaction((c) => rows(c, 'SELECT * FROM gwr_devices WHERE uid=?', [uid]))
  let success = 0
  for (const item of list) {
    const sub = decode(item.payload)
    if (!safeEndpoint(sub.endpoint)) continue
    try {
      await sendNotification(
        sub,
        JSON.stringify({
          title: 'Grow Wealth Research',
          body: 'Your desk has an update. Sign in to review it.',
        }),
        {
          TTL: 900,
          timeout: 7500,
          vapidDetails: {
            publicKey: env.VAPID_PUBLIC_KEY,
            privateKey: env.VAPID_PRIVATE_KEY,
            subject: env.VAPID_SUBJECT,
          },
        },
      )
      success++
    } catch (err) {
      if ([410, 404].includes(err.statusCode))
        await inTransaction((c) =>
          c.execute('DELETE FROM gwr_devices WHERE id=? AND uid=?', [item.id, uid]),
        )
    }
  }
  if (!success) throw Error('Push unavailable')
  return success + ' device(s) accepted'
}
async function lease() {
  return inTransaction(async (c) => {
    await c.query('SELECT id FROM gwr_meta WHERE id=1 FOR UPDATE')
    const pending = await rows(
      c,
      "SELECT rid,payload FROM gwr_messages WHERE state IN ('Queued','Sending') ORDER BY seq LIMIT 80 FOR UPDATE",
    )
    const tasks = []
    for (const row of pending) {
      const m = decode(row.payload)
      if (m.status === 'Sending') {
        if (Date.now() - Date.parse(m.updated) < 180000) continue
        m.status = 'Failed'
        m.lastError = 'Delivery uncertain. Check provider before retry.'
      } else {
        const [person] = await rows(c, 'SELECT payload FROM gwr_people WHERE rid=?', [m.uid])
        const u = person && decode(person.payload)
        const [template] = await rows(c, 'SELECT payload FROM gwr_templates WHERE rid=?', [m.event])
        const allowed = !template || decode(template.payload)[m.channel.toLowerCase()] !== false
        // This release sends operational notices only. Investment alerts stay locked.
        if (
          !allowed ||
          !u?.active ||
          m.call ||
          m.channel === 'SMS' ||
          (m.channel === 'Email' && (!u.verified || !u.channels?.includes('Email'))) ||
          (m.channel === 'Push' && !u.push)
        ) {
          m.status = 'Suppressed'
        } else if (
          (m.channel === 'Email' && !capabilities().smtp) ||
          (m.channel === 'Push' && !capabilities().push)
        ) {
          m.status = 'Disabled'
          m.lastError = 'Channel not configured'
        } else {
          m.status = 'Sending'
          m.lease = random()
          m.attempts++
          tasks.push({ u, m })
        }
      }
      m.updated = new Date().toISOString()
      await c.execute('UPDATE gwr_messages SET state=?,payload=? WHERE rid=?', [
        m.status,
        JSON.stringify(m),
        m.id,
      ])
      if (tasks.length === 6) break
    }
    if (pending.length)
      await c.query(
        "UPDATE gwr_meta SET payload=JSON_SET(payload,'$.rev',CAST(JSON_VALUE(payload,'$.rev') AS UNSIGNED)+1) WHERE id=1",
      )
    return tasks
  })
}
export async function deliver() {
  const tasks = await lease()
  await Promise.all(
    tasks.map(async ({ u, m }) => {
      try {
        m.ref =
          m.channel === 'Email'
            ? await email({ to: u.email, subject: m.subject, text: m.text })
            : await webPush(u.id)
        m.status = 'Accepted'
        m.lastError = ''
      } catch {
        m.status = 'Failed'
        m.lastError = 'Provider could not confirm acceptance.'
      }
      const key = m.lease
      delete m.lease
      m.updated = new Date().toISOString()
      await inTransaction(async (c) => {
        await c.query('SELECT id FROM gwr_meta WHERE id=1 FOR UPDATE')
        await c.execute(
          "UPDATE gwr_messages SET state=?,payload=? WHERE rid=? AND JSON_VALUE(payload,'$.lease')=?",
          [m.status, JSON.stringify(m), m.id, key],
        )
        await c.query(
          "UPDATE gwr_meta SET payload=JSON_SET(payload,'$.rev',CAST(JSON_VALUE(payload,'$.rev') AS UNSIGNED)+1) WHERE id=1",
        )
      })
    }),
  )
  return tasks.length
}

import { checkoutInfo } from './payments.mjs'
import mysql from 'mysql2/promise'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { owner, digest, check, Problem } from './security.mjs'
import { initialData } from '../seed.mjs'
import { permission, programmes, publicInfo, inGateway, eligible, LIVE } from '../catalog.mjs'
import { parseSheet, validateSheet } from '../prices.mjs'

const database = (globalThis.__gwrSql ??= {})
// All SQL identifiers are from this private map. Each business record gets a row,
// an indexed owner and a typed natural key. Nested histories stay with their parent.
const collections = {
  plans: 'id',
  ledger: 'month',
  people: 'id',
  leads: 'id',
  payments: 'id',
  subs: 'id',
  calls: 'id',
  complaints: 'id',
  messages: 'id',
  templates: 'event',
}
function db() {
  if (database.pool) return database.pool
  const e = process.env,
    u = e.DATABASE_URL ? new URL(e.DATABASE_URL) : null
  if (u && !['mysql:', 'mariadb:'].includes(u.protocol)) throw Error('Invalid database type')
  const host = u?.hostname || e.DB_HOST || '127.0.0.1'
  const config = {
    host: host === 'localhost' ? '127.0.0.1' : host,
    port: Number(u?.port || e.DB_PORT || 3306),
    user: u ? decodeURIComponent(u.username) : e.DB_USER,
    password: u ? decodeURIComponent(u.password) : e.DB_PASSWORD,
    database: u ? decodeURIComponent(u.pathname.slice(1)) : e.DB_NAME,
  }
  if (!config.user || !config.password || !config.database) throw Error('Missing database connection')
  return (database.pool = mysql.createPool({
    ...config,
    charset: 'utf8mb4',
    timezone: 'Z',
    connectTimeout: 6000,
    connectionLimit: Math.max(1, Math.min(+e.DB_POOL_SIZE || 4, 12)),
    waitForConnections: true,
    queueLimit: 40,
    enableKeepAlive: true,
    ssl: e.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  }))
}
export async function disconnect() {
  if (database.pool) await database.pool.end()
  database.pool = null
  database.init = null
}
export async function inTransaction(fn) {
  const c = await db().getConnection()
  try {
    await c.beginTransaction()
    const r = await fn(c)
    await c.commit()
    return r
  } catch (e) {
    await c.rollback()
    throw e
  } finally {
    c.release()
  }
}
export const rows = async (c, q, args = []) => (await c.query(q, args))[0]
const read = (t) => (typeof t === 'string' ? JSON.parse(t) : t)
const body = (s) => JSON.stringify({ rev: s.rev, serial: s.serial, config: s.config, source: s.source })
const make = async (name, fields) =>
  db().query(
    'CREATE TABLE IF NOT EXISTS gwr_' +
      name +
      ' (' +
      fields +
      ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
  )
export function prices() {
  const data = validateSheet(
    parseSheet(readFileSync(join(process.cwd(), 'config', 'pricing.csv'), 'utf8')),
    programmes,
    publicInfo.limit,
  )
  if (programmes.some((p) => !data[p.id])) throw Error('Missing plan in price sheet')
  return data
}
async function setup() {
  const admin = owner(),
    sheet = prices()
  await make('meta', 'id INT PRIMARY KEY, payload JSON NOT NULL')
  await make('audit', 'seq BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,payload JSON NOT NULL')
  await make(
    'sessions',
    'sid CHAR(64) PRIMARY KEY,uid VARCHAR(80) NOT NULL,expires BIGINT NOT NULL,version INT NOT NULL,KEY(uid),KEY(expires)',
  )
  await make(
    'limits',
    'bucket CHAR(64) PRIMARY KEY,hits INT NOT NULL,expires BIGINT NOT NULL, KEY(expires)',
  )
  await make(
    'devices',
    'id CHAR(64) PRIMARY KEY,uid VARCHAR(80) NOT NULL,payload JSON NOT NULL,KEY(uid)',
  )
  for (const k in collections)
    await make(
      k,
      'seq BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,rid VARCHAR(90) NOT NULL UNIQUE, uid VARCHAR(90),email VARCHAR(190) UNIQUE,state VARCHAR(40),payload JSON NOT NULL,KEY(uid),KEY(state)',
    )
  await inTransaction(async (c) => {
    await c.query("INSERT IGNORE INTO gwr_meta (id,payload) VALUES (1,'{}')")
    const m = read((await rows(c, 'SELECT payload FROM gwr_meta WHERE id=1 FOR UPDATE'))[0].payload)
    if (!m.rev) {
      const s = initialData(admin, sheet)
      s.source = sheet
      s.audit.push({
        at: new Date().toISOString(),
        by: 'System',
        action: 'Workspace created',
        detail: admin.name,
      })
      await save(c, s)
    } else {
      const update = initialData(admin, sheet).templates.find((t) => t.event === 'Payment update')
      await c.execute('INSERT IGNORE INTO gwr_templates(rid,payload) VALUES (?,?)', [
        update.event,
        JSON.stringify(update),
      ])
      // Re-deploying an unchanged sheet never resets prices edited in the admin console.
      const changes = Object.keys(sheet).filter(
        (k) => JSON.stringify(m.source?.[k]) !== JSON.stringify(sheet[k]),
      )
      if (changes.length) {
        const s = await load(c, m, ['plans'])
        s.source = sheet
        s.rev++
        for (const id of changes) {
          const p = s.plans.find((x) => x.id === id)
          if (p) p.prices = sheet[id]
        }
        s.audit.push({
          at: new Date().toISOString(),
          by: 'Deployment',
          action: 'Price sheet applied',
          detail: changes.join(', '),
        })
        await save(c, s)
      }
    }
  })
}
export async function ready() {
  if (!database.init)
    database.init = setup().catch((e) => {
      database.init = null
      throw e
    })
  await database.init
}
export async function throttle(id, max = 12, seconds = 300) {
  const time = Date.now(),
    expires = (Math.floor(time / (seconds * 1000)) + 1) * seconds * 1000
  const key = digest(id + '|' + expires)
  await db().execute(
    'INSERT INTO gwr_limits(bucket,hits,expires) VALUES (?,1,?) ON DUPLICATE KEY UPDATE hits=hits+1',
    [key, expires],
  )
  const [x] = await rows(db(), 'SELECT hits FROM gwr_limits WHERE bucket=?', [key])
  check(x.hits <= max, 'Too many attempts. Wait a few minutes before trying again.', 429)
  if (Math.random() < 0.025) {
    await db().execute('DELETE FROM gwr_limits WHERE expires<? LIMIT 200', [time])
    await db().execute('DELETE FROM gwr_sessions WHERE expires<? LIMIT 200', [time])
  }
}
async function load(c, meta, keys = [], uid) {
  const s = { ...meta, audit: [], sessions: {}, _before: {}, _c: c }
  for (const k in collections) {
    s[k] = []
    if (!keys.includes(k)) continue
    // Personal reads load this customer's subscriptions before the research register.
    if (k === 'calls' && uid && !s.subs.some((x) => inGateway(x, LIVE) && eligible(x))) continue
    const filter =
      uid && ['payments', 'subs', 'complaints', 'messages'].includes(k) ? ' WHERE uid=?' : ''
    const order = ['plans', 'people', 'templates'].includes(k)
      ? 'seq ASC'
      : k === 'ledger'
        ? 'rid DESC'
        : 'seq DESC'
    const old = (s._before[k] = new Map())
    for (const row of await rows(
      c,
      'SELECT rid,payload FROM gwr_' + k + filter + ' ORDER BY ' + order,
      filter ? [uid] : [],
    )) {
      const x = read(row.payload)
      old.set(row.rid, JSON.stringify(x))
      s[k].push(x)
    }
  }
  return s
}
export async function loadState(c, sid = '', write = false, view = '', subset = null) {
  const m = read(
    (await rows(c, 'SELECT payload FROM gwr_meta WHERE id=1' + (write ? ' FOR UPDATE' : '')))[0].payload,
  )
  let who, session
  if (sid) {
    const [a] = await rows(
      c,
      'SELECT p.payload,t.expires,t.version FROM gwr_sessions t JOIN gwr_people p ON t.uid=p.rid WHERE t.sid=? AND t.expires>?',
      [sid, Date.now()],
    )
    if (a) {
      const p = read(a.payload)
      if (p.active && a.version === (p.sessionVersion || 0)) {
        who = p
        session = { id: p.id, expires: a.expires }
      }
    }
  }
  const personal = who?.role === 'customer'
  let keys = subset || Object.keys(collections)
  if (!write) {
    const allowed = permission[who?.role] || []
    if (!who) keys = ['plans', 'ledger']
    else if (personal)
      keys = [
        'plans',
        'ledger',
        'subs',
        'payments',
        'complaints',
        'messages',
        ...(!who.hold ? ['calls'] : []),
      ]
    else if (!allowed.includes('reports')) {
      keys = ['plans', 'ledger', 'people', 'messages']
      for (const k of ['leads', 'calls', 'payments', 'complaints']) if (allowed.includes(k)) keys.push(k)
      if (allowed.includes('kyc') || allowed.includes('customers')) keys.push('subs')
      if (allowed.includes('calls')) keys.push('templates')
    }
  }
  const s = await load(c, m, keys, !write && personal ? who.id : null)
  if (who && !keys.includes('people')) {
    s.people = [who]
    s._readOnlyUser = true
  }
  if (session) s.sessions[sid] = session
  if (!write && ['owner', 'reviewer'].includes(who?.role)) {
    s.audit = (await rows(c, 'SELECT payload FROM gwr_audit ORDER BY seq DESC LIMIT 2000')).map((x) =>
      read(x.payload),
    )
  }
  return s
}
export async function save(c, s) {
  for (const k in collections) {
    if (k === 'people' && s._readOnlyUser) continue
    const changed = []
    for (const x of s[k]) {
      const id = x[collections[k]],
        data = JSON.stringify(x)
      if (s._before?.[k]?.get(id) === data) continue
      changed.push([
        id,
        x.uid || x.assignee || null,
        k === 'people' ? x.email : null,
        x.status || null,
        data,
      ])
    }
    if (!['plans', 'people', 'templates'].includes(k)) changed.reverse()
    for (let i = 0; i < changed.length; i += 100) {
      const set = changed.slice(i, i + 100)
      // Do not merge rows by an email collision.
      if (k === 'people') {
        for (const [id, uid, em, state, payload] of set) {
          if (s._before?.[k]?.has(id))
            await c.execute('UPDATE gwr_people SET email=?,payload=? WHERE rid=?', [em, payload, id])
          else
            await c.execute('INSERT INTO gwr_people (rid,email,payload) VALUES (?,?,?)', [
              id,
              em,
              payload,
            ])
        }
      } else
        await c.query(
          'INSERT INTO gwr_' +
            k +
            ' (rid,uid,email,state,payload) VALUES ? ON DUPLICATE KEY UPDATE uid=VALUES(uid),state=VALUES(state),payload=VALUES(payload)',
          [set],
        )
    }
  }
  if (s.audit.length)
    await c.query('INSERT INTO gwr_audit(payload) VALUES ?', [
      s.audit
        .slice()
        .reverse()
        .map((x) => [JSON.stringify(x)]),
    ])
  await c.execute('UPDATE gwr_meta SET payload=? WHERE id=1', [body(s)])
}
export async function publicState() {
  await ready()
  return inTransaction(async (c) => {
    const s = await loadState(c)
    return {
      ...checkoutInfo(),
      plans: s.plans.filter((x) => x.active),
      config: s.config,
      ledger: s.ledger,
      rev: s.rev,
      me: null,
    }
  })
}

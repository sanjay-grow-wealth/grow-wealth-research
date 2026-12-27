import { ready, inTransaction, loadState, save } from '../../../lib/server/database.mjs'
import { apply, tick } from '../../../lib/engine.mjs'
import { deliver } from '../../../lib/server/notifications.mjs'
import { reply, failure } from '../../../lib/server/http.mjs'
import { equal, check } from '../../../lib/server/security.mjs'
export async function POST(req) {
  try {
    const key = process.env.CRON_SECRET
    check(
      key?.length >= 32 && equal('Bearer ' + key, req.headers.get('authorization')),
      'Unauthorised.',
      401,
    )
    await ready()
    await inTransaction(async (c) => {
      const s = await loadState(c, '', true)
      let changed = tick(s)
      if (
        s.leads.some(
          (x) =>
            x.due &&
            x.due.slice(0, 10) <= new Date(Date.now() + 19800000).toISOString().slice(0, 10) &&
            x.reminded !== new Date(Date.now() + 19800000).toISOString().slice(0, 10),
        ) ||
        s.subs.length
      ) {
        s.sessions.scheduler = { id: 'owner', expires: Date.now() + 60000 }
        await apply(s, 'scheduler', 'run')
        s.audit[0].by = 'Scheduler'
        changed = true
      }
      if (changed) await save(c, s)
    })
    return reply({ processed: await deliver() })
  } catch (e) {
    return failure(e)
  }
}

import { ready, inTransaction } from '../../../lib/server/database.mjs'
import { reply } from '../../../lib/server/http.mjs'
export const dynamic = 'force-dynamic'
export async function GET() {
  try {
    await ready()
    await inTransaction((c) => c.query('SELECT id FROM gwr_meta WHERE id=1'))
    return reply({ status: 'ok', database: 'connected', paidAccess: false })
  } catch (err) {
    console.error('Health check', err.code || err.name)
    return reply({ status: 'unavailable' }, 503)
  }
}

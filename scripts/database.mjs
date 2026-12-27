import { ready, publicState, disconnect } from '../lib/server/database.mjs'
try {
  await ready()
  const data = await publicState()
  console.log('Connected. Tables ready. Active plans', data.plans.length)
} catch (e) {
  console.error('Database setup failed.', e.code || e.message)
  process.exitCode = 1
} finally {
  await disconnect()
}

export function validateSheet(rows, plans, limit) {
  const out = Object.create(null)
  if (!Array.isArray(rows) || !rows.length || rows.length > 500) throw Error('Provide 1–500 price rows.')
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 4) throw Error('Use four columns in the price sheet.')
    const [id, ...fees] = row.map((v) => String(v).trim())
    if (!plans.some((p) => p.id === id) || out[id]) throw Error('Duplicate or unknown plan ID.')
    if (fees.some((v) => !/^\d{1,9}$/.test(v) || +v > limit) || !fees.some(Number))
      throw Error('Use whole rupees within the fee limit. One duration must be available.')
    out[id] = { 1: +fees[0], 3: +fees[1], 6: +fees[2] }
  }
  return out
}
export function parseSheet(text) {
  const [header, ...rows] = text
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => l.split(',').map((x) => x.trim().replace(/^"([^"]*)"$/, '$1')))
  if (header.join(',') !== 'id,monthly,quarterly,half_yearly')
    throw Error('Use the original CSV column names.')
  return rows
}

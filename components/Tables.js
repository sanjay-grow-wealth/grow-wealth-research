'use client'
import { useState } from 'react'
import Pagination from '@mui/material/Pagination'
import { Download, Search, SlidersHorizontal, ArrowUpRight } from 'lucide-react'
import { useApp, Badge, Empty } from './Shared'
import { sheet } from './Files'
import { day, date } from '../lib/catalog.mjs'

export const col = (name, value, render, filter = false) => [
  name,
  typeof value === 'string' ? (x) => x[value] : value,
  render,
  filter,
]
export const tag = (name = 'Status', v = 'status') => col(name, v, (x, t) => <Badge>{t}</Badge>, true)
export const when = (name = 'Created', key = 'at') => col(name, (x) => date(x[key], true))
export const button = (label, fn) => (
  <button type="button" className="textLink" onClick={fn}>
    {label} <ArrowUpRight size={16} />
  </button>
)
export const person = (d, id) => d.people?.find((p) => p.id === id)?.name || id || 'Unassigned'
export const service = (d, id) => d.plans.find((p) => p.id === id)?.name || id
export const Detail = ({ pairs }) => (
  <dl className="details">
    {pairs.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v ?? '—'}</dd>
      </div>
    ))}
  </dl>
)
export function Timeline({ items }) {
  return (
    <ol className="timeline">
      {items.map((h, i) => {
        let note = h.text
        if (note.startsWith('{'))
          try {
            const v = JSON.parse(note)
            if (v.version)
              note =
                'Previous version ' +
                v.version +
                ' · ' +
                v.entry +
                '–' +
                v.high +
                ' · Stop ' +
                v.stop +
                ' · Targets ' +
                v.targets.join(', ') +
                ' · ' +
                v.note
          } catch {}
        return (
          <li key={i}>
            <strong>
              {h.by} {h.status && <Badge>{h.status}</Badge>}
            </strong>
            <p>{note}</p>
            <small>{date(h.at, true)} IST</small>
          </li>
        )
      })}
    </ol>
  )
}

export function Table({
  rows,
  cols,
  title = 'Records',
  dateKey = 'at',
  children,
  empty,
  allowExport = true,
  action,
}) {
  const { problem } = useApp()
  const [q, search] = useState(''),
    [filters, setFilters] = useState({}),
    [page, go] = useState(1),
    [show, open] = useState(false)
  const filtered = rows.filter((x) => {
    const t = x[dateKey],
      dateStr = t && (String(t).length <= 16 ? String(t).slice(0, 10) : day(t))
    if (
      (filters.from && (!dateStr || dateStr < filters.from)) ||
      (filters.to && (!dateStr || dateStr > filters.to))
    )
      return false
    if (!cols.every(([k, get]) => !filters[k] || String(get(x)) === filters[k])) return false
    return (
      !q.trim() ||
      [x.id, ...cols.map((c) => c[1](x))].join(' ').toLowerCase().includes(q.trim().toLowerCase())
    )
  })
  const size = 8,
    pages = Math.ceil(filtered.length / size),
    n = Math.min(page, pages) || 1
  function filter(k, val) {
    setFilters({ ...filters, [k]: val })
    go(1)
  }
  function reset() {
    setFilters({})
    go(1)
    search('')
  }
  function exportFile(format) {
    sheet(
      [cols.map((c) => c[0]), ...filtered.map((x) => cols.map((c) => c[1](x)))],
      title.replace(/\W/g, '-') + '-' + day(),
      format,
    ).catch(() => problem('Unable to export this file. Try again.'))
  }
  const active = Object.values(filters).filter(Boolean).length
  return (
    <section className="card directory">
      <div className="spread">
        <h2>
          {title} <small aria-live="polite">({filtered.length})</small>
        </h2>
        <div className="actions">{children}</div>
      </div>
      <div className="row tools">
        <label className="search">
          <Search size={18} />
          <input
            aria-label={'Search ' + title}
            type="search"
            value={q}
            onChange={(e) => {
              search(e.target.value)
              go(1)
            }}
            placeholder="Search records"
          />
        </label>
        {(dateKey || cols.some((c) => c[3])) && (
          <button className="btn secondary small" onClick={() => open(!show)} aria-expanded={show}>
            <SlidersHorizontal /> Filters {active || ''}
          </button>
        )}
        {allowExport &&
          ['csv', 'xlsx'].map((f) => (
            <button
              key={f}
              disabled={!filtered.length}
              className="textLink"
              onClick={() => exportFile(f)}
            >
              <Download />
              {f.toUpperCase()}
            </button>
          ))}
        {(q || active > 0) && (
          <button className="textLink" onClick={reset}>
            Clear
          </button>
        )}
      </div>
      {show && (
        <div className="row filterPanel">
          {cols
            .filter((c) => c[3])
            .map(([k, get]) => (
              <label key={k} className="field">
                {k}
                <select value={filters[k] || ''} onChange={(e) => filter(k, e.target.value)}>
                  <option value="">All</option>
                  {Array.from(new Set(rows.map(get)))
                    .filter(Boolean)
                    .map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                </select>
              </label>
            ))}
          {dateKey &&
            ['from', 'to'].map((k) => (
              <label className="field" key={k}>
                {k === 'from' ? 'From' : 'Through'}
                <input
                  type="date"
                  value={filters[k] || ''}
                  onChange={(e) => filter(k, e.target.value)}
                />
              </label>
            ))}
        </div>
      )}
      {filtered.length ? (
        <>
          <div
            className="tableBox"
            role="region"
            tabIndex="0"
            aria-label={title + ' · scroll for more columns'}
          >
            <table>
              <thead>
                <tr>
                  {action && <th scope="col">Action</th>}
                  {cols.map((c) => (
                    <th scope="col" key={c[0]}>
                      {c[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.slice((n - 1) * size, n * size).map((x, i) => (
                  <tr key={x.id || i}>
                    {action && <td>{action(x)}</td>}
                    {cols.map(([k, get, render]) => (
                      <td key={k}>{render ? render(x, get(x)) : String(get(x) ?? '') || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="spread pageTools">
            <small>
              {(n - 1) * size + 1}–{Math.min(n * size, filtered.length)} of {filtered.length} · IST
            </small>
            {pages > 1 && (
              <Pagination
                page={n}
                onChange={(_, v) => go(v)}
                siblingCount={0}
                count={pages}
                shape="rounded"
              />
            )}
          </div>
        </>
      ) : (
        <Empty>
          {rows.length ? 'No matches. Try clearing your filters.' : empty || 'No records yet.'}
        </Empty>
      )}
    </section>
  )
}

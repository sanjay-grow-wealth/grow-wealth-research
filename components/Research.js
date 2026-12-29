'use client'
import { useState } from 'react'
import { Plus, Download, Send } from 'lucide-react'
import { useApp, Field, Form, Title, Submit, Tick, Badge } from './Shared'
import { day, date, offset } from '../lib/catalog.mjs'
import { Table, Detail, Timeline, button, col, tag, when, service, person } from './Tables'
import { researchPDF } from './Files'

const live = (c) => ['Open', 'Partial'].includes(c.status)
function rr(c) {
  const entry = (+c.entry + (+c.high || +c.entry)) / 2,
    t = +c.targets?.[0]
  return entry && t && c.stop && entry !== +c.stop
    ? '1 : ' + Math.abs((t - entry) / (entry - c.stop)).toFixed(2)
    : '—'
}
function result(c) {
  const end = c.exit || (c.status === 'Stopped' ? c.stop : c.hit ? c.targets[c.hit - 1] : null)
  if (!end) return '—'
  return ((end - (c.entry + c.high) / 2) * (c.side === 'Buy' ? 1 : -1)).toFixed(2)
}
function EditCall({ call: c = {} }) {
  const { d, act } = useApp(),
    [preview, set] = useState(null)
  const correction = live(c),
    editor = !!c.id
  const [plan, choose] = useState(c.plan || d.plans.find((x) => x.active)?.id)
  const item = d.plans.find((x) => x.id === plan)
  const contract = ['Options', 'Futures', 'Commodities'].includes(item?.category)
  const fields = ['entry', 'high', 'stop', 't1', 't2', 't3']
  const defaults = [c.entry, c.high, c.stop, ...(c.targets || [])]
  const example = [210, 212, 204, 220, 225, 230]
  const template = d.templates.find((t) => t.event === (correction ? 'Call update' : 'New call'))
  const context = preview && {
    ...preview,
    entry: preview.entry + '–' + (preview.high || preview.entry),
    status: correction ? c.status : 'Open',
    targets: preview.targets.join(', '),
    note: preview.reason || preview.note,
  }
  const message = template?.text.replace(/\{(\w+)\}/g, (_, k) => String(context?.[k] ?? ''))
  return (
    <div className="roomy">
      <Title
        tag={editor ? c.id + ' · v' + c.version : 'Research desk'}
        title={correction ? 'Correct a live call' : editor ? 'Edit draft' : 'New research call'}
      >
        {d.paymentMode === 'razorpay_live'
          ? 'Published research appears only in eligible subscribers’ dashboards. Research alerts by email and SMS are disabled.'
          : 'Internal register. New calls do not go to subscribers in this mode.'}
      </Title>
      <div hidden={!!preview}>
        <Form
          onSubmit={(p, e) => {
            const payload = {
              ...p,
              plan,
              id: c.id,
              version: c.version,
              side: p.side || c.side,
              symbol: p.symbol || c.symbol,
              targets: [p.t1, p.t2, p.t3].filter(Boolean),
              publish: true,
            }
            if (e.nativeEvent.submitter?.value === 'draft') act('call', { ...payload, publish: false })
            else set(payload)
          }}
        >
          <Field
            label="Programme and audience"
            name="plan"
            options={d.plans
              .filter((p) => p.active || p.id === plan)
              .map((p) => [
                p.id,
                p.id === 'all' ? 'All active subscribers' : p.name + ' + all-in-one members',
              ])}
            value={plan || ''}
            onChange={(e) => choose(e.target.value)}
            disabled={correction}
            required
          />
          <div className="formGrid">
            <Field
              label="Symbol"
              name="symbol"
              maxLength={40}
              defaultValue={c.symbol || ''}
              readOnly={correction}
              required
            />
            <Field
              label="Side"
              name="side"
              options={['Buy', 'Sell']}
              defaultValue={c.side}
              disabled={correction}
            />
            <Field
              label="Valid through"
              name="valid"
              type="date"
              min={day()}
              defaultValue={c.valid || offset(1)}
              required
            />
            <Field
              label={contract ? 'Contract, expiry and strike' : 'Contract (optional)'}
              name="contract"
              defaultValue={c.contract}
              required={contract}
            />
            {fields.map((k, i) => (
              <Field
                key={k}
                label={['Entry from', 'Entry to', 'Stop-loss', 'Target 1', 'Target 2', 'Target 3'][i]}
                name={k}
                type="number"
                min=".01"
                step=".01"
                defaultValue={editor ? defaults[i] : example[i]}
                required={[0, 2, 3].includes(i)}
              />
            ))}
          </div>
          <Field
            label="Research rationale"
            area
            name="note"
            minLength={12}
            maxLength={2000}
            defaultValue={c.note}
            placeholder="Explain the setup, entry condition and invalidation."
            required
          />
          <Field
            label="Conflicts and disclosure"
            name="disclosure"
            defaultValue={c.disclosure || ''}
            required
          />
          {correction && <Field label="Correction reason for subscribers" name="reason" required />}
          <div className="row">
            {['SMS', 'Email', 'Push'].map((k) => (
              <Tick key={k} name={k} defaultChecked={c.channels ? c.channels.includes(k) : k !== 'SMS'}>
                {k}
              </Tick>
            ))}
          </div>
          <div className="actions">
            <Submit>Preview alert</Submit>
            {!correction && (
              <button type="submit" className="btn secondary" value="draft">
                Save draft
              </button>
            )}
          </div>
        </Form>
      </div>
      {preview && (
        <div className="stack">
          <div className="summaryBox">
            <small>
              Template preview ·{' '}
              {['SMS', 'Email', 'Push']
                .filter((k) => preview[k] && template?.[k.toLowerCase()])
                .join(' / ') || 'No enabled channel'}
            </small>
            <p>
              <strong>{message}</strong>
            </p>
          </div>
          <Detail
            pairs={[
              ['Audience', plan === 'all' ? 'All active plans' : item?.name],
              ['Side', preview.side],
              ['Risk / reward to T1', rr(preview)],
              ['Valid through', date(preview.valid)],
              ['Disclosure', preview.disclosure],
            ]}
          />
          <p>{preview.note}</p>
          <p className="fine">
            {d.paymentMode === 'razorpay_live'
              ? 'Only eligible subscribers with an active plan can see this update.'
              : 'Subscribers will not receive this publication.'}
          </p>
          <div className="actions">
            <button className="btn" onClick={() => act('call', preview)}>
              <Send />
              {correction ? 'Publish correction' : 'Publish call'}
            </button>
            <button className="btn secondary" onClick={() => set(null)}>
              Back to edit
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
function Update({ c, filing }) {
  const { act } = useApp()
  return (
    <>
      <Title tag={c.id} title={(filing ? 'Rationale · ' : 'Update · ') + c.symbol}>
        {filing
          ? 'Filing stages are internal records. No distribution is enabled.'
          : 'A target advances to the next level. The last target closes the call.'}
      </Title>
      <Form
        onSubmit={(p) => act(filing ? 'rationale' : 'event', { ...p, id: c.id, version: c.version })}
      >
        <Field
          label="Status"
          name="status"
          options={
            filing
              ? ['Prepared', 'Sent', 'Filed', 'Pending']
              : ['Target hit', 'Stopped', 'Closed', 'No entry', 'Withdrawn', 'Expired']
          }
        />
        {!filing && (
          <Field
            label="Exit price for manual close (optional)"
            name="exit"
            type="number"
            min=".01"
            step=".01"
          />
        )}
        <Field label={filing ? 'Internal filing note' : 'Subscriber update'} name="note" area required />
        <Submit>Confirm update</Submit>
      </Form>
    </>
  )
}
export function CallDetail({ c }) {
  const { d, me, show } = useApp(),
    staff = me.role !== 'customer',
    edit = me.role === 'owner' || (me.role === 'analyst' && me.id === c.authorId)
  const msgs = d.messages.filter((m) => m.call === c.id)
  return (
    <div className="roomy stack">
      <Title tag={c.id + ' · ' + service(d, c.plan)} title={c.symbol + ' · ' + c.side}>
        {c.author} · {date(c.at, true)} IST · Revision {c.version}
      </Title>
      <div className="spread">
        <Badge>{c.status}</Badge>
        <small>Valid through {date(c.valid)}</small>
      </div>
      <Detail
        pairs={[
          ['Entry', c.entry + ' – ' + c.high],
          ['Stop-loss', c.stop],
          ['Targets', c.targets.join(' / ')],
          ['Targets hit', c.hit],
          ['Risk / reward to T1', rr(c)],
          ['Contract', c.contract || '—'],
          ...(staff
            ? [
                ['Audience', c.audience?.length],
                ['Record', c.filing],
                ...Object.entries(c.stages || {}).map(([stage, when]) => [
                  stage + ' at',
                  date(when, true),
                ]),
                ['Channels', c.channels.join(', ')],
              ]
            : []),
        ]}
      />
      <h3>Research rationale</h3>
      <p>{c.note}</p>
      <p className="fine">{c.disclosure}</p>
      <div className="actions">
        {c.status !== 'Draft' && (
          <button className="btn secondary small" onClick={() => researchPDF([c], d.plans)}>
            <Download />
            Rationale PDF
          </button>
        )}
        {edit && (live(c) || c.status === 'Draft') && (
          <button className="btn secondary small" onClick={() => show(<EditCall call={c} />)}>
            {live(c) ? 'Correct call' : 'Edit draft'}
          </button>
        )}
        {edit && live(c) && (
          <button className="btn small" onClick={() => show(<Update c={c} />)}>
            Update outcome
          </button>
        )}
        {staff && c.status !== 'Draft' && (
          <button className="btn small secondary" onClick={() => show(<Update c={c} filing />)}>
            Update filing
          </button>
        )}
      </div>
      {staff && msgs.length > 0 && (
        <p>
          {msgs.filter((m) => m.status === 'Delivered').length} of {msgs.length} messages delivered ·{' '}
          {msgs.filter((m) => m.status === 'Failed').length} failed
        </p>
      )}
      <h3>Activity</h3>
      <Timeline items={c.history} />
    </div>
  )
}
export function Calls({ register = false }) {
  const { d, me, show } = useApp(),
    staff = me.role !== 'customer',
    edit = ['owner', 'analyst'].includes(me.role)
  const [dateGroup, setGroup] = useState('')
  const rows = d.calls.filter((c) => !register || c.status !== 'Draft')
  const groups = [...new Set(rows.map((c) => day(c.at)))].sort().reverse()
  const list = rows.filter((c) => !dateGroup || day(c.at) === dateGroup)
  return (
    <div className="stack">
      {register && (
        <div className="card spread">
          <Field
            label="Publication date"
            value={dateGroup}
            onChange={(e) => setGroup(e.target.value)}
            options={[
              ['', 'All dates'],
              ...groups.map((g) => [
                g,
                date(g) + ' · ' + rows.filter((c) => day(c.at) === g).length + ' calls',
              ]),
            ]}
          />
          <span>
            {list.filter((c) => c.filing === 'Filed').length} of {list.length} filed
          </span>
          <button
            className="btn secondary small"
            disabled={!list.length}
            onClick={() => researchPDF(list, d.plans)}
          >
            <Download />
            Date bundle PDF
          </button>
        </div>
      )}
      <Table
        title={register ? 'Rationale records' : 'Call register'}
        rows={list}
        allowExport={staff}
        action={(c) => button('View', () => show(<CallDetail c={c} />))}
        cols={[
          col('Symbol', 'symbol'),
          col('Segment', (c) => d.plans.find((p) => p.id === c.plan)?.category, null, true),
          ...(register
            ? [tag('Filing', 'filing'), col('Last filing', (c) => date(c.filedAt, true))]
            : []),
          tag(),
          tag('Side', 'side'),
          col('Programme', (c) => service(d, c.plan), null, true),
          col('Entry', (c) => c.entry + '–' + c.high),
          col('Stop', 'stop'),
          col('Targets', (c) => c.targets.join(' / ')),
          col('Hits', (c) => String(c.hit), null, true),
          col('R/R', rr),
          ...(staff ? [col('Points', result)] : []),
          col('Valid until', (c) => date(c.valid), null, true),
          when('Recorded'),
          col('ID', 'id'),
          col('Analyst', 'author', null, true),
        ]}
        empty="No research calls for your current access. Only eligible subscribers receive newly published calls."
      >
        {!register && edit && (
          <button className="btn small" onClick={() => show(<EditCall />)}>
            <Plus />
            New call
          </button>
        )}
      </Table>
      <p className="fine">
        Internal register. Risk / reward uses the midpoint of entry and first target.{' '}
        {staff
          ? 'Points are indicative per unit at the recorded exit, stop or last target, before costs.'
          : ''}
      </p>
    </div>
  )
}
export function Messages() {
  const { d, me, act, show } = useApp(),
    staff = me.role !== 'customer'
  return (
    <Table
      title={staff ? 'Delivery log' : 'My notifications'}
      rows={d.messages}
      cols={[
        col('Channel', 'channel', null, true),
        col('Event', 'event', null, true),
        ...(staff ? [tag(), col('Subscriber', (m) => person(d, m.uid), null, true)] : []),
        col('Call', 'call', null, true),
        when(),
        col('Message', 'text'),
        ...(staff ? [col('Attempts', 'attempts'), col('Reference', 'ref')] : []),
      ]}
      allowExport={staff}
      action={(m) =>
        button('Read', () =>
          show(
            <div className="stack">
              <Title tag={m.channel + ' · ' + date(m.at, true)} title={m.event}>
                {m.subject}
              </Title>
              <p>{m.text}</p>
              {staff && (
                <p>
                  {m.ref} · {m.status} · {m.attempts} attempt(s) {m.lastError}
                </p>
              )}
              {['owner', 'support'].includes(me.role) &&
                ['Queued', 'Failed', 'Disabled'].includes(m.status) &&
                ['Push', 'Email'].includes(m.channel) && (
                  <button className="btn" onClick={() => act('resend', { id: m.id })}>
                    Retry delivery
                  </button>
                )}
            </div>,
          ),
        )
      }
    />
  )
}
export function Templates() {
  const { d, act, show } = useApp()
  function edit(t) {
    show(
      <>
        <Title tag="Alert template" title={t.event}>
          Use {'{note}'} for operational updates. SMS mappings are saved for future use. Current
          subscription alerts stay disabled. Common fields include{' '}
          {'{symbol}, {side}, {entry}, {targets}, {stop}, {note}, {status}, {plan}, {end}'}.
        </Title>
        <Form onSubmit={(p) => act('template', { ...p, event: t.event })}>
          <Field name="subject" label="Email subject" defaultValue={t.subject} required />
          <Field name="dlt" label="DLT template ID (future SMS)" defaultValue={t.dlt} />
          <Field
            name="text"
            area
            rows={5}
            label="Message"
            defaultValue={t.text}
            required
            maxLength={700}
          />
          <div className="row">
            <Tick name="sms" defaultChecked={t.sms}>
              SMS
            </Tick>
            <Tick name="push" defaultChecked={t.push}>
              Browser push
            </Tick>
            <Tick name="email" defaultChecked={t.email}>
              Email
            </Tick>
          </div>
          <Submit />
        </Form>
      </>,
    )
  }
  return (
    <Table
      rows={d.templates}
      title="Notification templates"
      dateKey={null}
      cols={[
        col('Event', 'event'),
        col(
          'Channels',
          (t) =>
            [t.sms ? 'SMS' : '', t.email ? 'Email' : '', t.push ? 'Push' : '']
              .filter(Boolean)
              .join(' / ') || 'Off',
        ),
        col('Template ID', 'dlt'),
        col('Content', 'text'),
      ]}
      action={(t) => button('Edit', () => edit(t))}
    />
  )
}

'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Download, Plus } from 'lucide-react'
import { useApp, Field, Form, Title, Submit, Tick, Badge, Confirm, Empty } from './Shared'
import { day, date, total, money, periods, refundAmount, tax } from '../lib/catalog.mjs'
import { Table, Detail, button, col, tag, when, service } from './Tables'
import { Checkout } from './Subscribe'
import { parseSheet } from '../lib/prices.mjs'
import { invoice } from './Files'

function Order({ o }) {
  const { me, d, show, act } = useApp(),
    client = me.role === 'customer'
  const s = d.subs.find((s) => s.order === o.id),
    amt = o.test ? o.amount : refundAmount(d, o)
  return (
    <div className="stack">
      <Title tag={o.id + ' · ' + o.status} title={o.label}>
        {o.customer} · {periods[o.months]}
      </Title>
      <Detail
        pairs={[
          ['Fee', money(o.base)],
          ['Illustrative GST', money(tax(o.base))],
          ['Total', money(o.amount)],
          ['Mode', o.mode],
          ['Reference', o.ref],
          ['Recorded', date(o.at, true)],
          ['Terms', 'v' + o.consent.terms + ' · ' + date(o.consent.at, true)],
          ['Receipt', o.invoice || '—'],
          ...(s ? [['Validity', date(s.start) + ' – ' + date(s.end)]] : []),
          ...(o.refund != null ? [['Refund', money(o.refund)]] : []),
        ]}
      />
      {o.invoice && (
        <button className="btn" onClick={() => invoice(o, s, d.config)}>
          <Download />
          Download test receipt
        </button>
      )}
      {o.status === 'Pending' &&
        o.gateway === 'mock' &&
        [true, false].map((paid) => (
          <button
            key={String(paid)}
            className={'btn ' + (!paid ? 'secondary' : '')}
            onClick={() => act('resolve', { id: o.id, paid })}
          >
            {paid ? 'Confirm delayed success' : 'Confirm delayed failure'}
          </button>
        ))}
      {client && ['Failed', 'Cancelled'].includes(o.status) && me.selection && (
        <Link href="/onboarding" className="btn">
          Resume checkout
        </Link>
      )}
      {(s || o.test) &&
        ['Paid', 'Refund requested'].includes(o.status) &&
        (!client || (o.status === 'Paid' && (o.test || s?.status === 'Active'))) && (
          <button
            className="btn secondary"
            onClick={() =>
              show(
                <Confirm
                  title={client ? 'Request cancellation?' : 'Confirm simulated refund?'}
                  text={
                    'Estimated unused value · ' +
                    money(amt) +
                    '. ' +
                    (client
                      ? 'Finance can review this simulated request.'
                      : 'No money moves. This only updates the test record.')
                  }
                  accept={client ? 'Send request' : 'Refund and cancel'}
                  onYes={() => act(client ? 'cancel' : 'refund', { id: o.id, agree: true })}
                />,
              )
            }
          >
            {client ? 'Request cancellation' : 'Refund payment'}
          </button>
        )}
    </div>
  )
}
function Manual() {
  const { d, act } = useApp()
  const options = d.people.filter(
    (u) =>
      u.role === 'customer' &&
      u.active &&
      !u.hold &&
      u.selection?.consent &&
      u.selection.consent.terms === d.config.terms &&
      !d.payments.some((o) => o.uid === u.id && o.status === 'Pending'),
  )
  const [id, set] = useState(options[0]?.id)
  const u = options.find((x) => x.id === id),
    s = u?.selection
  return (
    <>
      <Title tag="Finance" title="Test an offline payment">
        Test the finance workflow using an acknowledged quote. No real credits or subscriptions are
        recorded.
      </Title>
      {!s ? (
        <Empty>
          No eligible applications. In a subscriber session, accept the terms and choose My desk.
        </Empty>
      ) : (
        <Form onSubmit={(p) => act('manual', { ...p, id, request: crypto.randomUUID(), key: s.key })}>
          <Field
            label="Subscriber"
            value={id}
            onChange={(e) => set(e.target.value)}
            options={options.map((u) => [u.id, u.name + ' · ' + u.id])}
          />
          <p>
            {service(d, s.plan)} · {s.months} month(s) · {money(total(s.base))}
          </p>
          <Field
            label="Amount received · INR"
            type="number"
            name="amount"
            min=".01"
            step=".01"
            key={id}
            defaultValue={total(s.base)}
            required
          />
          <Field label="Mode" name="mode" options={['NEFT', 'UPI', 'Bank transfer', 'Other']} />
          <Field label="Client reference" name="ref" required />
          <Tick name="verified" required>
            I verified the simulated credit.
          </Tick>
          <Submit>Record test credit</Submit>
        </Form>
      )}
    </>
  )
}
export function Payments() {
  const { d, me, show } = useApp(),
    staff = me.role !== 'customer'
  return (
    <Table
      title={staff ? 'Test payment records' : 'Test orders & receipts'}
      rows={d.payments}
      cols={[
        col('Order', 'id'),
        tag(),
        col('Amount (INR)', 'amount', (x, v) => money(v)),
        ...(staff ? [col('Subscriber', 'customer', null, true)] : []),
        col('Service', 'label', null, true),
        col('Mode', 'mode', null, true),
        when(),
        col('Invoice', 'invoice'),
        col('Reference', 'ref'),
        col('Refund (INR)', 'refund'),
        col('Access ends', (o) => date(d.subs.find((s) => s.order === o.id)?.end)),
      ]}
      action={(o) => button(o.invoice ? 'Invoice' : 'Review', () => show(<Order o={o} />))}
    >
      {staff && (
        <button className="btn small" onClick={() => show(<Manual />)}>
          <Plus />
          Test payment
        </button>
      )}
    </Table>
  )
}
export function Subscriptions() {
  const { d, me, show } = useApp()
  return (
    <div className="stack">
      <div className="spread">
        <p>Renewals start after the last paid term of the same plan. There is no automatic billing.</p>
        <Link className="btn small" href="/pricing">
          Browse plans
        </Link>
      </div>
      {!d.subs.length && <Empty>No subscriptions yet.</Empty>}
      {me.selection && (
        <Link href="/onboarding" className="btn secondary">
          Resume application
        </Link>
      )}
      {d.subs.map((s) => {
        const item = d.plans.find((p) => p.id === s.plan),
          o = d.payments.find((x) => x.id === s.order)
        const months = item?.prices[o?.months]
          ? o.months
          : +Object.keys(periods).find((m) => item?.prices[m])
        return (
          <article key={s.id} className="card spread">
            <div>
              <Badge>
                {o.test || s?.status === 'Active'
                  ? s.start > day()
                    ? 'Scheduled'
                    : me.hold || me.kyc !== 'Approved'
                      ? 'Suspended'
                      : 'Active'
                  : s.status}
              </Badge>
              <h2>{s.label}</h2>
              <p>
                {date(s.start)} – {date(s.end)}
              </p>
              <small>
                {s.id} · {o?.status}
              </small>
            </div>
            <div className="actions">
              {o && (
                <button className="btn small secondary" onClick={() => show(<Order o={o} />)}>
                  Invoice
                </button>
              )}
              {item?.active && months > 0 && (
                <button
                  className="btn small"
                  onClick={() => show(<Checkout plan={item} months={months} />)}
                  disabled={d.config.pause || !!me.hold}
                >
                  Renew
                </button>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}
function EditPlan({ item: p = {} }) {
  const { act } = useApp()
  return (
    <div className="roomy">
      <Title tag="Product catalogue" title={p.id ? 'Edit programme' : 'New programme'}>
        Enter pre-tax prices in rupees. A zero disables the term. Existing receipts keep their original
        prices.
      </Title>
      <Form onSubmit={(v) => act('plan', { ...v, id: p.id })}>
        <div className="formGrid">
          <Field label="Programme name" name="name" defaultValue={p.name} maxLength={70} required />
          <Field
            label="Segment"
            name="category"
            options={p.id === 'all' ? ['Bundle'] : ['Equity', 'Futures', 'Options', 'Commodities']}
            defaultValue={p.category}
            required
          />
        </div>
        <Field label="Summary" name="desc" area defaultValue={p.desc} maxLength={300} required />
        <Field
          label="Features · one per line"
          name="features"
          area
          defaultValue={p.features?.join('\n')}
          required
        />
        <div className="formGrid">
          {Object.entries(periods).map(([k, t]) => (
            <Field
              name={k}
              key={k}
              type="number"
              min="0"
              step="1"
              label={t + ' · INR'}
              defaultValue={p.prices?.[k] || 0}
              required
            />
          ))}
        </div>
        <Tick name="active" defaultChecked={p.active ?? true}>
          Available for purchase
        </Tick>
        <Submit>Save programme</Submit>
      </Form>
    </div>
  )
}
export function Catalogue() {
  const { d, show } = useApp()
  return (
    <Table
      title="Research programmes"
      rows={d.plans}
      dateKey={null}
      cols={[
        col('Programme', 'name'),
        tag('State', (x) => (x.active ? 'Active' : 'Disabled')),
        col('Segment', 'category', null, true),
        ...Object.entries(periods).map(([k, t]) =>
          col(
            t,
            (x) => x.prices[k],
            (x, v) => (v ? money(v) : 'Off'),
          ),
        ),
      ]}
      action={(x) => button('Edit', () => show(<EditPlan item={x} />))}
    >
      <PriceSheet />
      <button className="btn small" onClick={() => show(<EditPlan />)}>
        <Plus />
        Add programme
      </button>
    </Table>
  )
}

function PriceSheet() {
  const { d, show, act, problem } = useApp()
  function download() {
    const csv = [
      'id,monthly,quarterly,half_yearly',
      ...d.plans.map((p) => [p.id, p.prices[1], p.prices[3], p.prices[6]].join(',')),
    ].join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = 'pricing.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  function edit() {
    show(
      <>
        <Title tag="Price sheet" title="Update prices from CSV">
          Download the current sheet first. Keep IDs unchanged. A zero hides a duration. Existing
          receipts retain the original fee.
        </Title>
        <Form
          onSubmit={async (p) => {
            try {
              if (p.sheet.size > 100000) throw Error('Upload a smaller CSV.')
              const rows = parseSheet(await p.sheet.text())
              await act('prices', { rows })
            } catch (e) {
              problem(e.message)
            }
          }}
        >
          <Field type="file" accept=".csv" name="sheet" label="Updated pricing CSV" required />
          <Tick name="confirm" required>
            Apply changes to all listed plans
          </Tick>
          <Submit>Publish prices</Submit>
        </Form>
      </>,
    )
  }
  return (
    <>
      <button className="btn secondary small" onClick={download}>
        Download prices
      </button>
      <button className="btn secondary small" onClick={edit}>
        Import prices
      </button>
    </>
  )
}

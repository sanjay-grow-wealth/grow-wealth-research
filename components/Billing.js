'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Download, Plus } from 'lucide-react'
import { useApp, Field, Form, Title, Submit, Tick, Badge, Confirm, Empty } from './Shared'
import { day, date, money, periods, tax, isGateway, inGateway } from '../lib/catalog.mjs'
import { Table, Detail, button, col, tag, when } from './Tables'
import { Checkout } from './Subscribe'
import { parseSheet } from '../lib/prices.mjs'
import { invoice } from './Files'

// A historical entry is an internal note, separate from gateway settlement.
function ReferenceForm() {
  const { d, act } = useApp()
  return (
    <div className="roomy">
      <Title tag="Finance" title="Record an external reference">
        For historical reconciliation only. This private entry cannot collect funds, issue a receipt or
        change a subscription.
      </Title>
      <Form onSubmit={(p) => act('reference', p)}>
        <Field
          label="Customer"
          name="uid"
          options={[
            ['', 'Choose customer'],
            ...d.people.filter((u) => u.role === 'customer').map((u) => [u.id, u.name + ' · ' + u.id]),
          ]}
          required
        />
        <Field label="Plan" name="plan" options={d.plans.map((p) => [p.id, p.name])} required />
        <div className="formGrid">
          <Field label="Existing reference" name="reference" maxLength={80} minLength={3} required />
          <Field
            label="Method"
            name="mode"
            options={['UPI', 'NEFT', 'Bank transfer', 'Other']}
            required
          />
          <Field
            label="Recorded amount (INR)"
            name="amount"
            type="number"
            step=".01"
            min=".01"
            max="99999999"
            required
          />
          <Field label="Payment date" name="date" type="date" max={day()} required />
          <Field label="Term start" name="start" type="date" required />
          <Field label="Duration" name="months" options={Object.entries(periods)} required />
        </div>
        <Tick name="agree" required>
          I checked this reference against an existing record. I have included no card or bank account
          numbers.
        </Tick>
        <Submit>Record reference</Submit>
      </Form>
    </div>
  )
}

function Order({ id }) {
  const { me, d, show, act, busy, problem } = useApp(),
    client = me.role === 'customer'
  const o = d.payments.find((o) => o.id === id)
  if (!o) return <Empty>Order unavailable.</Empty>
  if (o.internal)
    return (
      <div className="stack">
        <Title tag={o.id + ' · Finance'} title={o.label}>
          Internal reference only · No plan activation
        </Title>
        <Detail
          pairs={[
            ['Customer', o.customer + ' · ' + o.uid],
            ['Recorded amount', money(o.amount)],
            ['Method', o.mode],
            ['Reference', o.externalRef],
            ['Payment date', date(o.at)],
            ['Term', date(o.start) + ' – ' + date(o.end)],
            ['Entered by', o.recordedBy],
            ['Entered on', date(o.recordedAt, true)],
          ]}
        />
      </div>
    )
  const s = d.subs.find((x) => x.order === o.id)
  const gateway = isGateway(o.gateway),
    current = inGateway(o, d.paymentMode)
  return (
    <div className="stack">
      <Title tag={o.id + ' · ' + o.status} title={o.label}>
        {o.customer} · {periods[o.months]}
      </Title>
      {o.needsReview && o.status !== 'Refunded' && (
        <p className="alert">
          Funds received without activation. Do not pay again.{' '}
          {client
            ? 'Contact the desk for a refund.'
            : 'Review the changed order and refund this payment.'}
        </p>
      )}
      {o.test && <p className="sandboxNote">Preview record · No funds collected.</p>}
      <Detail
        pairs={[
          ['Fee', money(o.base)],
          [o.test ? 'Illustrative GST' : 'GST', money(tax(o.base, o.gstPercent))],
          ['Total', money(o.amount)],
          ['Method', gateway ? o.mode.replace(/ test$/i, '') : 'Archived'],
          ['Order reference', gateway ? o.ref || '—' : '—'],
          ['Payment reference', o.providerPayment || '—'],
          ['Recorded', date(o.at, true)],
          ['Terms', 'v' + o.consent.terms + ' · ' + date(o.consent.at, true)],
          ['Receipt', o.invoice || '—'],
          ...(s ? [['Validity', date(s.start) + ' – ' + date(s.end)]] : []),
          ...(o.refundId ? [['Refund reference', o.refundId]] : []),
          ...(o.refund != null ? [['Refund', money(o.refund)]] : []),
        ]}
      />
      {o.invoice && (
        <button
          className="btn"
          onClick={() =>
            invoice(o, s, d.config).catch(() => problem('Unable to create receipt. Please try again.'))
          }
        >
          <Download />
          Download receipt
        </button>
      )}
      {current && client && !o.invoice && (
        <Link className="btn" href={'/onboarding?order=' + o.id}>
          View checkout
        </Link>
      )}
      {gateway && o.ref && current && (!o.invoice || o.status === 'Refund pending') && (
        <button
          className="btn secondary"
          disabled={busy}
          onClick={() => act('checkOrder', { id }, { keep: true })}
        >
          Check status
        </button>
      )}
      {current &&
        o.invoice &&
        (client
          ? o.status === 'Paid'
          : ['Paid', 'Refund requested', 'Refund failed', 'Review required'].includes(o.status)) && (
          <button
            className="btn secondary"
            disabled={busy}
            onClick={() =>
              show(
                <Confirm
                  title={client ? 'Request a refund?' : 'Submit a full refund?'}
                  text={
                    o.id +
                    ' · ' +
                    money(o.amount) +
                    ' · ' +
                    (client
                      ? 'The desk will review this request.'
                      : !o.test
                        ? 'This will return real funds to the customer and cancel the associated subscription after confirmation.'
                        : 'Razorpay will process a sandbox refund. This preview term will close on confirmation.')
                  }
                  accept={client ? 'Send request' : 'Confirm refund'}
                  onYes={() => act(client ? 'cancel' : 'refund', { id, agree: true })}
                />,
              )
            }
          >
            {client ? 'Request refund' : 'Refund via Razorpay'}
          </button>
        )}
    </div>
  )
}
export function Payments() {
  const { d, me, show } = useApp(),
    staff = me.role !== 'customer'
  return (
    <Table
      title={staff ? 'Payments & refunds' : 'Orders & receipts'}
      rows={d.payments}
      cols={[
        col('Order', 'id'),
        ...(staff
          ? [
              col('Environment', (o) =>
                o.internal
                  ? 'External'
                  : o.test
                    ? 'Preview'
                    : inGateway(o, 'razorpay_live')
                      ? 'Live'
                      : 'Archived',
              ),
            ]
          : []),
        tag(),
        col('Amount (INR)', 'amount', (x, v) => money(v)),
        ...(staff ? [col('Subscriber', 'customer', null, true)] : []),
        col('Service', 'label', null, true),
        col(
          'Method',
          (o) =>
            o.internal ? o.mode : isGateway(o.gateway) ? o.mode.replace(/ test$/i, '') : 'Archived',
          null,
          true,
        ),
        when(),
        col('Receipt', 'invoice'),
        col(
          'Reference',
          (o) => o.externalRef || o.providerPayment || (isGateway(o.gateway) ? o.ref : '—'),
        ),
        col('Refund (INR)', 'refund'),
        col('Term ends', (o) => date(o.end || d.subs.find((s) => s.order === o.id)?.end)),
      ]}
      action={(o) => button(o.invoice ? 'Receipt' : 'Review', () => show(<Order id={o.id} />))}
    >
      {staff && (
        <span className="fine">Preview and reference records are excluded from collections.</span>
      )}
      {staff && (
        <button className="btn small" onClick={() => show(<ReferenceForm />)}>
          <Plus />
          Record reference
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
        <p>Each renewal starts after the last term of the same plan. No automatic billing.</p>
        <Link className="btn small" href="/pricing">
          Browse plans
        </Link>
      </div>
      {!d.subs.length && <Empty>No subscriptions yet.</Empty>}
      {me.selection && (
        <Link href="/onboarding" className="btn secondary">
          Resume checkout
        </Link>
      )}
      {d.subs.map((s) => {
        const item = d.plans.find((p) => p.id === s.plan && p.active)
        const o = d.payments.find((x) => x.id === s.order)
        const months = item?.prices[o?.months]
          ? o.months
          : +Object.keys(periods).find((m) => item?.prices[m])
        return (
          <article key={s.id} className="card spread">
            <div>
              <Badge>{s.status === 'Active' && s.start > day() ? 'Scheduled' : s.status}</Badge>
              <h2>{s.label}</h2>
              <p>
                {date(s.start)} – {date(s.end)}
              </p>
              {s.test && <small>Preview · No live calls</small>}
            </div>
            <div className="actions">
              {o && (
                <button className="btn small secondary" onClick={() => show(<Order id={o.id} />)}>
                  View receipt
                </button>
              )}
              {!!months && !me.hold && !d.config.pause && inGateway(o, d.paymentMode) && (
                <button
                  className="btn small"
                  onClick={() => show(<Checkout plan={item} months={months} />)}
                >
                  Renew plan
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

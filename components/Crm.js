'use client'
import { PushSettings, VerifyEmail } from './Notifications'
import { useState } from 'react'
import Link from 'next/link'
import { Plus, Phone, Upload } from 'lucide-react'
import { useApp, Field, Form, Title, Submit, Tick, Badge, useContact, CaseForm } from './Shared'
import { day, date, eligible, currentTerm, roles, statuses, offset } from '../lib/catalog.mjs'
import { Table, Detail, Timeline, button, col, tag, when, person, service } from './Tables'
import { sheet, leadsFile, pdf } from './Files'

function ImportLeads() {
  const { act, problem } = useApp()
  const [report, set] = useState('')
  return (
    <>
      <Title tag="Lead directory" title="Import enquiries">
        Import only leads with documented permission. Include headers in row one. Duplicates are skipped
        by phone or email.
      </Title>
      <Form
        onSubmit={async (p) => {
          try {
            const rows = await leadsFile(p.leads)
            const r = await act('import', { rows, agree: p.agree }, { keep: true, quiet: true })
            if (r) set(r.msg)
          } catch (e) {
            problem(e.message)
          }
        }}
      >
        <button
          type="button"
          className="textLink slim"
          onClick={() =>
            sheet(
              [
                ['name', 'phone', 'email', 'city', 'service', 'campaign'],
                [
                  'Ravi Sample',
                  '9000099999',
                  'ravi9@example.test',
                  'Pune',
                  'Intraday Cash Plus',
                  'Webinar',
                ],
              ],
              'Lead-template',
            )
          }
        >
          Download CSV template
        </button>
        <Field
          label="CSV or Excel file"
          name="leads"
          type="file"
          accept=".csv,.xlsx"
          required
          hint="Up to 500 rows and 1 MB"
        />
        <Tick name="agree" required>
          I confirm permission to contact these leads.
        </Tick>
        <Submit>Import records</Submit>
        {report && (
          <div className="alert" role="status">
            {report}
          </div>
        )}
      </Form>
    </>
  )
}
function AddLead() {
  const { d, act } = useApp(),
    fields = useContact()
  return (
    <>
      <Title tag="CRM" title="Add lead" />
      <Form onSubmit={(p) => act('addLead', p)}>
        {fields}
        <Field name="city" label="City" />
        <Field name="campaign" label="Campaign (optional)" maxLength={80} />
        <Field
          name="service"
          label="Programme"
          options={['General enquiry', ...d.plans.map((x) => x.name)]}
        />
        <Field name="note" area label="Initial note" />
        <Tick name="agree" required>
          Permission to contact confirmed for this record.
        </Tick>
        <Submit>Add lead</Submit>
      </Form>
    </>
  )
}
function Lead({ l }) {
  const { me, d, act } = useApp(),
    [status, set] = useState(l.status),
    [calling, call] = useState(false)
  return (
    <div className="roomy stack">
      <Title tag={l.id + ' · ' + l.source} title={l.name}>
        {l.phone} · {l.email} · {l.city} · {l.service}
      </Title>
      {l.status === 'Opted out' ? (
        <p>Opted out. Contact and follow-up are disabled.</p>
      ) : (
        <Form
          onSubmit={(p) => act('lead', { ...p, id: l.id, called: calling, revision: l.history.length })}
        >
          <a href={'tel:+91' + l.phone} className="btn secondary" onClick={() => call(true)}>
            <Phone /> {calling ? 'Log call outcome' : 'Call ' + l.phone}
          </a>
          <div className="formGrid">
            {me.role !== 'caller' && (
              <Field
                label="Assigned caller"
                name="assignee"
                defaultValue={l.assignee}
                options={[
                  ['', 'Unassigned'],
                  ...d.people.filter((x) => x.role === 'caller' && x.active).map((x) => [x.id, x.name]),
                ]}
              />
            )}
            <Field
              label="Outcome"
              name="status"
              value={status}
              onChange={(e) => set(e.target.value)}
              options={statuses}
            />
            {!['Converted', 'Not interested', 'Opted out'].includes(status) && (
              <Field
                label="Next call · IST"
                name="due"
                type="datetime-local"
                defaultValue={l.due}
                required={['Follow-up', 'Interested'].includes(status)}
              />
            )}
          </div>
          {me.role !== 'caller' && (
            <Field name="campaign" label="Campaign" defaultValue={l.campaign} maxLength={80} />
          )}
          {status === 'Opted out' && (
            <p className="alert danger">This will block future outreach to this number.</p>
          )}
          <Field name="note" label="Interaction note" area maxLength={500} required={calling} />
          <Submit>Save interaction</Submit>
        </Form>
      )}
      <h3>Activity history · {l.history.length}</h3>
      <Timeline items={l.history} />
    </div>
  )
}
function dueState(l) {
  if (!l.due) return 'Unscheduled'
  const t = new Date(Date.now() + 19800000).toISOString().slice(0, 16)
  return l.due < t ? 'Overdue' : l.due.slice(0, 10) === day() ? 'Due today' : 'Upcoming'
}
export function Leads({ follow = false }) {
  const { d, me, show } = useApp()
  const rows = follow ? d.leads.filter((x) => x.due).sort((a, b) => a.due.localeCompare(b.due)) : d.leads
  return (
    <div className="stack">
      {follow && (
        <div className="actions">
          {['Overdue', 'Due today', 'Upcoming'].map((t) => (
            <Badge key={t}>{t + ' · ' + rows.filter((l) => dueState(l) === t).length}</Badge>
          ))}
        </div>
      )}
      <Table
        title={follow ? 'Scheduled follow-ups' : 'Enquiry directory'}
        rows={rows}
        dateKey={follow ? 'due' : 'at'}
        cols={[
          col('Name', 'name'),
          tag(),
          col('Phone', 'phone'),
          col('Next call · IST', (x) => x.due?.replace('T', ' ')),
          col('Timing', dueState, null, true),
          col('Caller', (x) => person(d, x.assignee), null, true),
          col('Service', 'service', null, true),
          col('Source', 'source', null, true),
          col('Campaign', 'campaign', null, true),
          col('City', 'city', null, true),
          col('Email', 'email'),
          col('Interactions', (x) => x.history.filter((h) => h.by !== 'Enquiry').length),
          col('Last note', (x) => x.history[0]?.text),
          when(),
          col('ID', 'id'),
        ]}
        action={(x) => button('Open', () => show(<Lead l={x} />))}
      >
        {!follow && (
          <>
            {me.role !== 'caller' && (
              <button className="btn secondary small" onClick={() => show(<Assign />)}>
                Assign leads
              </button>
            )}
            {me.role !== 'caller' && (
              <button className="btn secondary small" onClick={() => show(<ImportLeads />)}>
                <Upload />
                Import
              </button>
            )}
            <button className="btn small" onClick={() => show(<AddLead />)}>
              <Plus />
              Add lead
            </button>
          </>
        )}
      </Table>
    </div>
  )
}

function VerificationLog({ u }) {
  if (!u.kycHistory?.length) return null
  return (
    <div className="stack">
      <div className="spread">
        <h3>Verification history</h3>
        <button
          type="button"
          className="textLink"
          onClick={() =>
            pdf('Desk-' + u.kycRef, 'Verification activity', [
              [
                u.name,
                u.id + '   /   ' + u.kyc,
                'Activity record only. This export contains no identity documents.',
              ],
              ...u.kycHistory.map((h) => [
                h.status + '   /   ' + date(h.at, true) + ' IST',
                h.by,
                h.text,
              ]),
            ])
          }
        >
          Download activity PDF
        </button>
      </div>
      <Timeline items={u.kycHistory} />
    </div>
  )
}
const releasedFor = (u, d) =>
  !!u.billing?.by &&
  u.billing.family === u.family &&
  u.billing.phone === u.phone &&
  u.billing.terms === d.config.terms
function Customer({ user: u, review }) {
  const { act, d, me } = useApp(),
    subs = d.subs.filter(
      (x) => x.uid === u.id && (d.paymentMode !== 'razorpay_live' || x.test === false),
    )
  return (
    <div className="roomy stack">
      <Title tag={u.id + ' · Subscriber'} title={u.name}>
        {u.email} · {u.phone}
      </Title>
      <Detail
        pairs={[
          [
            'Selected service',
            service(d, u.selection?.plan || subs.find((x) => currentTerm(x))?.plan) || '—',
          ],
          [
            'Consent',
            date(u.selection?.consent?.at || d.payments.find((x) => x.uid === u.id)?.consent?.at, true),
          ],
          [
            'Access',
            u.hold
              ? 'On hold'
              : subs.some((x) => x.test && currentTerm(x))
                ? 'Preview only'
                : subs.some((x) => eligible(x)) && releasedFor(u, d)
                  ? 'Enabled'
                  : 'No entitlement',
          ],
          ['Family', u.family],
        ]}
      />
      {subs.map((x) => (
        <p key={x.id}>
          {x.label} · {date(x.start)} — {date(x.end)} · {x.status}
        </p>
      ))}
      {review && <VerificationLog u={u} />}
      {review && (
        <p className="alert">KYC is closed. No documents can be uploaded or approvals granted.</p>
      )}
      {!review && me.role === 'owner' && (
        <Form onSubmit={(p) => act('member', { ...p, id: u.id })}>
          <Field
            label="Family reference"
            name="family"
            defaultValue={u.family}
            hint="The family fee cap is shared by accounts with this reference."
            required
          />
          <Tick name="hold" defaultChecked={u.hold}>
            Suspend access and delivery
          </Tick>
          <Submit>Update access</Submit>
        </Form>
      )}
      {!review && me.role === 'owner' && d.paymentMode === 'razorpay_live' && (
        <Form
          key={u.id + (u.billing?.at || '')}
          onSubmit={(p) =>
            act('billingAccess', {
              id: u.id,
              terms: d.config.terms,
              family: u.family,
              phone: u.phone,
              previous: u.billing?.at || '',
              enable: !releasedFor(u, d),
              confirm: p.confirm === 'on',
            })
          }
        >
          <h3>Live billing</h3>
          {releasedFor(u, d) ? (
            <p>
              Enabled on {date(u.billing.at, true)} IST. Withdrawing permission also stops dashboard
              research access. It does not issue a refund.
            </p>
          ) : (
            <>
              <p>
                Changing the family clears billing permission. Save changes first and confirm the client
                and agreement in the firm's records before allowing payment.
              </p>
              <Tick name="confirm" required>
                I have confirmed this client's identity, completed onboarding and agreement to terms v
                {d.config.terms} in our external records.
              </Tick>
            </>
          )}
          <Submit disabled={!releasedFor(u, d) && !!u.hold}>
            {releasedFor(u, d) ? 'Withdraw live billing' : 'Enable live billing'}
          </Submit>
        </Form>
      )}
    </div>
  )
}
export function Customers({ review = false }) {
  const { d, show } = useApp()
  const [renew, set] = useState(false)
  const plans = (u) =>
    d.subs.filter((x) => x.uid === u.id && (d.paymentMode !== 'razorpay_live' || x.test === false))
  const rows = d.people
    .filter(
      (x) =>
        x.role === 'customer' && (!renew || plans(x).some((s) => currentTerm(s) && s.end <= offset(7))),
    )
    .sort((a, b) => Number(b.kyc === 'Pending') - Number(a.kyc === 'Pending'))
  return (
    <Table
      title={review ? 'Verification requests' : 'Subscriber directory'}
      dateKey="created"
      rows={rows}
      cols={[
        col('Name', 'name'),

        ...(review
          ? [
              col('Route', 'check', null, true),
              col('Attempt', 'attempt'),
              col('Last check', (x) => date(x.checked, true)),
              col('Request', 'kycRef'),
            ]
          : [
              col(
                'Access',
                (u) =>
                  u.hold
                    ? 'On hold'
                    : plans(u).some((s) => s.test && currentTerm(s))
                      ? 'Preview only'
                      : plans(u).some((s) => eligible(s)) && releasedFor(u, d)
                        ? 'Active'
                        : plans(u).some((s) => s.status === 'Expired')
                          ? 'Expired'
                          : 'Inactive',
                null,
                true,
              ),
              ...(d.paymentMode === 'razorpay_live'
                ? [
                    col('Live billing', (u) =>
                      u.hold ? 'On hold' : releasedFor(u, d) ? 'Enabled' : 'Awaiting review',
                    ),
                  ]
                : []),
              col('Services', (u) =>
                plans(u)
                  .map((s) => s.label)
                  .join(', '),
              ),
              col('End dates', (u) =>
                plans(u)
                  .map((s) => date(s.end))
                  .join(', '),
              ),
            ]),
        col('Email', 'email'),
        col('Mobile', 'phone'),
        col('ID', 'id'),
        when('Joined', 'created'),
      ]}
      action={(u) =>
        button(review ? 'Review' : 'View', () => show(<Customer user={u} review={review} />))
      }
    >
      {!review && (
        <Tick checked={renew} onChange={(e) => set(e.target.checked)}>
          Expiring within 7 days
        </Tick>
      )}
    </Table>
  )
}
function Staff({ u = {} }) {
  const { act } = useApp()
  return (
    <>
      <Title tag="People and access" title={u.id ? 'Edit team member' : 'Add team member'}>
        Use a private staff address and a unique password. Edits sign this account out. Removing a caller
        releases assigned leads.
      </Title>
      <Form onSubmit={(p) => act('staff', { ...p, id: u.id })}>
        <Field name="name" label="Full name" defaultValue={u.name} required />
        <Field name="email" type="email" label="Work email" defaultValue={u.email} required />
        <Field
          name="role"
          label="Role"
          defaultValue={u.role}
          options={Object.entries(roles).filter(([k]) => !['owner', 'customer'].includes(k))}
        />
        <Field
          name="password"
          type="password"
          label={u.id ? 'Reset password (optional)' : 'Password'}
          autoComplete="new-password"
          required={!u.id}
        />
        <Tick name="active" defaultChecked={u.active ?? true}>
          Account enabled
        </Tick>
        <Submit />
      </Form>
    </>
  )
}
function ChangeOwnerPassword() {
  const { me, act, notify } = useApp()
  return (
    <>
      <Title tag={me.name} title="Change my password">
        Saving signs you out on all devices. Sign in again with your new password.
      </Title>
      <Form
        onSubmit={async (fields) => {
          const result = await act('changeOwnerPassword', fields, { go: '/login' })
          if (result) notify(result.msg)
        }}
      >
        <input type="text" autoComplete="username" value={me.email} readOnly hidden />
        <Field
          label="Current password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
        <Field
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          hint="A unique phrase of several words is easier to remember."
          required
        />
        <Field
          label="Confirm new password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
        />
        <Submit>Change password and sign out</Submit>
      </Form>
    </>
  )
}
export function Team() {
  const { d, me, show } = useApp()
  return (
    <Table
      rows={d.people.filter((u) => u.role !== 'customer')}
      title="Team directory"
      dateKey={null}
      cols={[
        col('Name', 'name'),
        col('Role', (x) => roles[x.role], null, true),
        col('Email', 'email'),
        tag('Account', (x) => (x.active ? 'Enabled' : 'Disabled')),
      ]}
      action={(u) => (u.role === 'owner' ? 'Protected' : button('Edit', () => show(<Staff u={u} />)))}
    >
      {me.role === 'owner' && (
        <button className="btn secondary small" onClick={() => show(<ChangeOwnerPassword />)}>
          Change my password
        </button>
      )}
      <button className="btn small" onClick={() => show(<Staff />)}>
        <Plus />
        Add member
      </button>
    </Table>
  )
}
function Case({ item }) {
  const { me, act } = useApp()
  return (
    <div className="stack">
      <Title tag={item.id + ' · ' + item.status} title={item.title}>
        {item.name} · {item.email}
      </Title>
      <Timeline items={item.thread} />
      <Form onSubmit={(p) => act('reply', { ...p, id: item.id })}>
        {me.role !== 'customer' && (
          <Field
            label="Status"
            name="status"
            options={['In progress', 'Resolved', 'Closed']}
            defaultValue={item.status}
          />
        )}
        <Field name="note" required label="Reply" area maxLength={1200} />
        <Submit>{me.role === 'customer' ? 'Add response' : 'Record reply'}</Submit>
      </Form>
    </div>
  )
}
export function Cases() {
  const { me, d, show } = useApp()
  return (
    <div className="stack">
      <Table
        rows={d.complaints}
        title="Support & complaints"
        cols={[
          col('Case', 'id'),
          col('Subject', 'title'),
          tag(),
          col('Type', 'category', null, true),
          col('Name', 'name'),
          when(),
          col('Latest response', (x) => x.thread.at(-1)?.text),
        ]}
        action={(c) => button('Open', () => show(<Case item={c} />))}
      >
        {me.role === 'customer' && (
          <button
            className="btn small"
            onClick={() =>
              show(
                <>
                  <Title tag="Help desk" title="Open a case" />
                  <CaseForm kind="Support" />
                </>,
              )
            }
          >
            <Plus />
            New case
          </button>
        )}
      </Table>
      <Link className="textLink slim" href="/compliance#grievance-redressal">
        Grievance escalation options
      </Link>
    </div>
  )
}
export function Profile() {
  const { me, act } = useApp()
  return (
    <div className="card stack">
      <h2>{me.name}</h2>
      <p>
        {me.email} · {me.id}
      </p>
      <Detail pairs={[['Verified email', me.verified ? 'Yes' : 'No']]} />

      <VerifyEmail />
      <PushSettings />
      {me.selection && (
        <Link className="textLink slim" href="/onboarding">
          Continue onboarding
        </Link>
      )}
      <Form onSubmit={(p) => act('profile', { ...p, email: me.email, name: me.name })}>
        <div className="formGrid">
          <Field name="phone" type="tel" label="Mobile number" defaultValue={me.phone} required />
          <Field
            name="password"
            type="password"
            autoComplete="current-password"
            label="Password for number change"
            hint="Leave blank if your number stays the same."
          />
        </div>
        <h3>Service alerts</h3>
        <div className="row">
          {['Email'].map((k) => (
            <Tick key={k} name={k} defaultChecked={me.channels.includes(k)}>
              {k}
            </Tick>
          ))}
        </div>
        <p>In-app messages are always available. Enable email after confirming your address.</p>
        <Submit>Save preferences</Submit>
      </Form>
    </div>
  )
}

function Assign() {
  const { d, act } = useApp(),
    [q, set] = useState('')
  const records = d.leads
    .filter(
      (x) =>
        !['Opted out', 'Converted'].includes(x.status) &&
        [x.name, x.campaign, x.service, x.phone, x.source, x.id, person(d, x.assignee)]
          .join(' ')
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .slice(0, 100)
  const [ids, choose] = useState([])
  return (
    <div className="stack">
      <Title tag="CRM" title="Assign leads">
        Choose up to 100 open enquiries. Search by campaign, owner or name. Closed records are excluded.
      </Title>
      <Field
        label="Find leads"
        type="search"
        value={q}
        onChange={(e) => {
          set(e.target.value)
          choose([])
        }}
      />
      <button className="textLink" onClick={() => choose(ids.length ? [] : records.map((x) => x.id))}>
        {ids.length ? 'Clear selection' : 'Select visible records'}
      </button>
      <div className="listSelect">
        {records.map((x) => (
          <Tick
            key={x.id}
            checked={ids.includes(x.id)}
            onChange={(e) => choose(e.target.checked ? [...ids, x.id] : ids.filter((id) => id !== x.id))}
          >
            {x.name} · {x.id} · {x.campaign || x.source}
          </Tick>
        ))}
      </div>
      <Form onSubmit={(p) => act('assign', { ...p, ids })}>
        <Field
          name="assignee"
          label="Assign to"
          options={[
            ['', 'Unassigned'],
            ...d.people.filter((x) => x.active && x.role === 'caller').map((x) => [x.id, x.name]),
          ]}
        />
        <Submit disabled={!ids.length}>Update {ids.length} leads</Submit>
      </Form>
    </div>
  )
}

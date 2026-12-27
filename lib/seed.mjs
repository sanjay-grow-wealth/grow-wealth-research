import { publicInfo, programmes, events } from './catalog.mjs'
export const templateText = {
  'New call': '{symbol} • {side} at {entry} • Stop {stop} • Targets {targets}. {status}',
  'Call update': '{symbol} • {status} • {note}',
  'Target hit': '{symbol} • {status} • {note}',
  'Stop hit': '{symbol} • {status} • {note}',
  'Call closed': '{symbol} • {status} • {note}',
  Rationale: 'Research note for {symbol} • {note}',
  Subscription: '{plan} is confirmed. Valid through {end}.',
  Renewal: '{plan} ends on {end}. Visit your desk to review renewal.',
}

export function initialData(owner, prices) {
  return {
    rev: 1,
    serial: 1000,
    config: { ...publicInfo },
    people: [owner],
    ledger: [],
    audit: [],
    plans: structuredClone(programmes).map((p) => ({ ...p, prices: prices[p.id] })),
    templates: events.map((event) => ({
      event,
      text: templateText[event] || '{note}',
      sms: false,
      email: true,
      push: true,
      dlt: '',
      subject: event + ' • Grow Wealth Research',
    })),
    leads: [],
    calls: [],
    subs: [],
    payments: [],
    messages: [],
    complaints: [],
    sessions: {},
  }
}

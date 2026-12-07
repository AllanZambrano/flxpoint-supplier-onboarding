import type { Supplier } from './data'

/**
 * The demo inbox. Every email the prototype would send lands here instead, so a walkthrough can show
 * what the supplier and Dana actually receive. Nothing leaves the browser.
 */
export interface Mail {
  id: string
  to: string
  toName: string
  /** Who the email is for, for the inbox filter. */
  audience: 'supplier' | 'coastline'
  subject: string
  /** Paragraphs; a line starting with "• " renders as a list item. */
  body: string[]
  /** `as` opens the setup as a colleague who was sent one step. */
  cta?: { label: string; open: { kind: 'setup' | 'review'; supplierId: string; as?: string } }
  supplierId: string
  at: string
  read?: boolean
}

export const DANA = { name: 'Dana Ruiz', email: 'dana@coastline-example.com' }
/** "Bluefin Home Goods’", not "Goods’s". */
export const poss = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`)
const first = (name: string) => name.replace(/ \(.*\)/, '').split(' ')[0]
const now = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
let n = 0
const mail = (m: Omit<Mail, 'id' | 'at'> & { at?: string }): Mail => ({ id: `m${Date.now()}-${n++}`, at: m.at ?? now(), ...m })

const hello = (s: Supplier) => (s.contact.endsWith('team') ? `Hi ${s.contact},` : `Hi ${first(s.contact)},`)
const LIST = /^\s*(\d+[.)]|[-•*])\s+/
const SAFETY = 'Coastline will never ask for a password, API key or tax ID by email. You enter those only inside your setup page.'

export const inviteMail = (s: Supplier) => mail({
  to: s.email, toName: s.contact, audience: 'supplier', supplierId: s.id,
  subject: `Coastline Living invited ${s.name} to start selling`,
  body: [
    hello(s),
    `Coastline Living would like to carry ${poss(s.name)} products. Setup takes most suppliers about 15 minutes, and you can stop and come back any time.`,
    'What we’ll ask for:',
    `• Your products, your price to us and stock, however you keep them today: a spreadsheet, your Shopify store, our API or EDI`,
    `• How you want our orders, and how tracking comes back`,
    `• Your carriers and ship days (we ask for orders to ship within ${s.req.handlingDays} business days)`,
    'If a step needs your IT or warehouse team, you can send just that step to them from the page.',
    SAFETY,
    `Questions? Reply to this email, or write to me at ${DANA.email}.`,
    `Dana, Ops Manager at Coastline Living`,
  ],
  cta: { label: 'Start your setup', open: { kind: 'setup', supplierId: s.id } },
})

export const newLinkMail = (s: Supplier) => ({ ...inviteMail(s), subject: `Your new setup link for Coastline Living`, body: [hello(s), 'Here’s a fresh link to your setup. The old one no longer works.', SAFETY, 'Dana, Ops Manager at Coastline Living'] })

export const reminderMail = (s: Supplier) => mail({
  to: s.email, toName: s.contact, audience: 'supplier', supplierId: s.id,
  subject: `Your Coastline setup is waiting on one step`,
  body: [
    hello(s),
    `${poss(s.name)} setup is saved where you left it. The next step is waiting on ${s.waitingOn !== '—' && s.waitingOn !== 'You' && s.waitingOn !== s.contact ? s.waitingOn : 'you'}, and it picks up exactly where you stopped.`,
    'Stuck on something? Reply to this email and Dana will help, or send the step to a colleague from the page.',
    'Dana, Ops Manager at Coastline Living',
  ],
  cta: { label: 'Pick up where you left off', open: { kind: 'setup', supplierId: s.id } },
})

export const cleanupMail = (s: Supplier, handled: string[], left: string[] = []) => mail({
  to: s.email, toName: s.contact, audience: 'supplier', supplierId: s.id,
  subject: left.length ? 'We’re handling part of your file on our side' : 'We’re accepting your file as is',
  body: [
    hello(s),
    left.length ? 'We’re handling some of the problems in your 846 on our side.' : 'We’re accepting your 846 as is. You don’t need to change your EDI setup.',
    'What Coastline now handles on its side, for this file and every one after it:',
    ...handled.map((h) => `• ${h}`),
    ...(left.length ? ['Still needed from you in the file:', ...left.map((t) => `• ${t}`)] : []),
    `${left.length ? 'Then reply' : 'One thing left: reply'} to test order CL-TEST-850-001.`,
    'Dana, Ops Manager at Coastline Living',
  ],
})

/** When Dana turns a rule back off, the supplier hears that those fixes are theirs again. */
export const cleanupOffMail = (s: Supplier, left: string[]) => mail({
  to: s.email, toName: s.contact, audience: 'supplier', supplierId: s.id,
  subject: 'Change to how we read your file',
  body: [
    hello(s),
    'We’ve stopped handling part of your 846 on our side, so your file needs these changes again:',
    ...left.map((t) => `• ${t}`),
    'Sorry for the back and forth. Reply here if anything is unclear.',
    'Dana, Ops Manager at Coastline Living',
  ],
})

export const handoffMail = (s: Supplier, from: string, to: { name: string; email: string }, task: string, note: string) => mail({
  to: to.email, toName: to.name, audience: 'supplier', supplierId: s.id,
  subject: `${first(from)} needs your help with ${task} for Coastline Living`,
  body: [
    `Hi ${first(to.name)},`,
    `${from} at ${s.name} is connecting your products to Coastline Living and sent you one step: ${task}. It usually takes a few minutes.`,
    ...(note.trim() ? [`Their note: “${note.trim()}”`] : []),
    'The link opens just that step. Everything else stays with them, and they’ll see it the moment you’re done.',
    SAFETY,
  ],
  cta: { label: 'Open your step', open: { kind: 'setup', supplierId: s.id, as: to.name } },
})

export const fixListMail = (s: Supplier, to: string, text: string) => mail({
  to: s.email, toName: s.contact === to ? to : `${s.contact} (for ${to})`, audience: 'supplier', supplierId: s.id,
  subject: `What to change so ${s.name} can go live`,
  // Numbered or dashed lines in the draft become list items; everything else stays a paragraph.
  body: text.split(/\n{2,}/).flatMap((p) => p.split('\n').some((l) => LIST.test(l)) ? p.split('\n').map((l) => (LIST.test(l) ? `• ${l.replace(LIST, '')}` : l)) : [p.replace(/\n/g, ' ')]).map((p) => p.trim()).filter(Boolean),
  cta: { label: 'Open your setup', open: { kind: 'setup', supplierId: s.id } },
})

export const sentMail = (s: Supplier, pending?: string) => [
  mail({
    to: DANA.email, toName: DANA.name, audience: 'coastline', supplierId: s.id,
    subject: `${s.name} is ready for your review`,
    body: [
      'Hi Dana,',
      `${s.contact.replace(/ \(.*\)/, '')} finished ${poss(s.name)} setup and sent it to you. Every check passed and a test order went through all four jobs.`,
      ...(pending ? [`Still to come: ${pending.charAt(0).toLowerCase()}${pending.slice(1)}.`] : []),
      ...(s.business && s.business.terms !== 'Net 30' ? [`One thing to decide: they asked for ${s.business.terms} payment terms instead of Net 30.`] : []),
    ],
    cta: { label: `Review ${s.name}`, open: { kind: 'review', supplierId: s.id } },
  }),
  mail({
    to: s.email, toName: s.contact, audience: 'supplier', supplierId: s.id,
    subject: 'We got your setup',
    body: [hello(s), `Thanks. Dana at Coastline reviews it, usually the same day. Nothing goes live until she approves, and you’ll get an email the moment it does.`, 'Dana, Ops Manager at Coastline Living'],
  }),
]

/** A supplier's question the help box sent on to Dana. */
export const questionMail = (s: Supplier, from: string, step: string, question: string) => mail({
  to: DANA.email, toName: DANA.name, audience: 'coastline', supplierId: s.id,
  subject: `Question from ${s.name}`,
  body: ['Hi Dana,', `${from} at ${s.name} asked this from the setup page${step ? `, on the “${step}” step` : ''}:`, `“${question.slice(0, 1000)}”`, 'Reply to them by email. Their setup is saved where they left it.'],
  cta: { label: 'Open their setup', open: { kind: 'review', supplierId: s.id } },
})

export const liveMail = (s: Supplier) => mail({
  to: s.email, toName: s.contact, audience: 'supplier', supplierId: s.id,
  subject: `${s.name} is live on Coastline Living`,
  body: [
    hello(s),
    `You’re approved. Your catalog imports on the next run, and Coastline’s first orders will reach you the way you set up.`,
    ...(s.business && s.business.terms !== 'Net 30' ? [`Your ${s.business.terms} payment terms are approved.`] : []),
    'Need to change a contact or your ship days? Sign in to your setup any time.',
    'Dana, Ops Manager at Coastline Living',
  ],
})

/** A few emails that already went out before the demo starts, so the inbox isn't empty. */
export const SEED_MAIL = (suppliers: Supplier[]): Mail[] => {
  const by = (id: string) => suppliers.find((s) => s.id === id)!
  const summit = by('summit')
  const harbor = by('harbor')
  return [
    { ...sentMail(harbor)[0], at: '1 h ago' },
    { ...reminderMail(summit), subject: 'Second reminder: your Coastline setup is waiting on one step', at: 'Dec 2', read: true },
    { ...reminderMail(summit), at: 'Nov 30', read: true },
  ]
}

export const termsMail = (s: Supplier) => mail({
  to: s.email, toName: s.contact, audience: 'supplier', supplierId: s.id,
  subject: `About payment terms for ${s.name}`,
  body: [
    hello(s),
    `Thanks for asking about ${s.business?.terms ?? 'longer'} terms. Coastline pays all suppliers Net 30, so we can’t offer ${s.business?.terms ?? 'that'} right now.`,
    'If Net 30 works for you, just reply “Net 30 is fine” and I’ll approve you the same day. Everything else is ready.',
    `Dana, Ops Manager at Coastline Living`,
  ],
})

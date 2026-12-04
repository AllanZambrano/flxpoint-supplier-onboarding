import { handoffMail } from './lib/mail'
import { useEffect, useState } from 'react'
import type { Flow } from './Supplier'
import { BusyButton, Modal } from './ui'

/**
 * "Send this step to a colleague": the person with the access (IT, the website person) gets a link to one step,
 * the owner keeps the rest, and the step hands back when the colleague is done.
 */
export function useHandoff(flow: Flow, task: string, defaults: { name: string; email: string }) {
  const { supplier, actingAs, setActingAs, update, notify, mail } = flow
  const owner = supplier.contact.replace(/ \(.*\)/, '')
  const [open, setOpen] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [finished, setFinished] = useState(false)
  const waiting = !!sentTo && !finished && actingAs !== sentTo

  const button = !sentTo && (
    <button className="btn secondary small" onClick={() => setOpen(true)}>Send this step to a colleague</button>
  )

  const notice = waiting && (
    <div className="notice">
      <h3>Sent to {sentTo}</h3>
      <p>They'll get a link to just this step ({task}). If they haven't opened it by tomorrow morning, we'll remind them. You'll see it here as soon as it's done.</p>
      <button className="btn small" onClick={() => setActingAs(sentTo!)}>Open {sentTo!.split(' ')[0]}'s link (demo)</button>
    </div>
  )

  const modal = open && (
    <HandoffModal from={owner} task={task} defaults={defaults} onClose={() => setOpen(false)} onSend={(name, email, note) => {
      mail(handoffMail(supplier, owner, { name, email }, task, note))
      setSentTo(name)
      setOpen(false)
      update(supplier.id, { waitingOn: name, lastActivity: `${owner} sent ${task} to ${name}` })
      notify(`Sent to ${name}`)
    }} />
  )

  /** Call when the colleague's part is done. */
  const handBack = () => {
    if (!sentTo || actingAs !== sentTo) return
    setFinished(true)
    notify(`${sentTo} finished ${task}. ${owner.split(' ')[0]} takes it from here.`)
    setActingAs(owner)
    update(supplier.id, { waitingOn: owner, lastActivity: `${sentTo} finished ${task}` })
  }

  // The colleague's email link opens the page as them, but only while their step is still open; a stale link does nothing.
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent<{ supplierId: string; as: string }>).detail; if (d.supplierId === supplier.id && d.as === sentTo && !finished) setActingAs(d.as) }
    window.addEventListener('coastline:act-as', f)
    return () => window.removeEventListener('coastline:act-as', f)
  }, [supplier.id, sentTo, finished, setActingAs])

  /** True while the colleague is the one using the page. */
  const asColleague = !!sentTo && !finished && actingAs === sentTo
  return { button, notice, modal, waiting, handBack, asColleague, owner: owner.split(' ')[0] }
}

function HandoffModal({ from, task, defaults, onClose, onSend }: {
  from: string; task: string; defaults: { name: string; email: string }; onClose: () => void; onSend: (name: string, email: string, note: string) => void
}) {
  const [name, setName] = useState(defaults.name)
  const [email, setEmail] = useState(defaults.email)
  const [msg, setMsg] = useState(`Hi ${defaults.name.split(' ')[0]}, can you do ${task} for Coastline? It takes about 5 minutes.`)
  return (
    <Modal title="Send this step to a colleague" onClose={onClose}>
      <form className="stack" onSubmit={(e) => e.preventDefault()}>
        <p className="muted">They'll only see {task}, and {from} keeps the rest.</p>
        <div className="grid2">
          <label className="field">Name<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
          <label className="field">Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        </div>
        <label className="field">Message<input value={msg} onChange={(e) => setMsg(e.target.value)} /></label>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
          <BusyButton type="button" className="btn" busyText="Sending link…" ms={900} disabled={!name || !/.+@.+\..+/.test(email)} onClick={() => onSend(name, email, msg)}>Send link</BusyButton>
        </div>
      </form>
    </Modal>
  )
}

import { useState } from 'react'
import type { Business, Supplier } from './lib/data'
import { Check, SecurityNote } from './ui'

/** Coastline's standard terms. Asking for other terms is allowed; Dana sees it flagged in her review instead of an email thread. */
export const COASTLINE_TERMS = 'Net 30'
const TERMS = ['Net 30', 'Net 45', 'Net 60'] as const
export const RETURNS: Record<Business['returns'], string> = {
  standard: '30-day returns. Coastline sends unopened items back to you.',
  defective: 'Defective or damaged items only, with a photo.',
  none: 'No returns. Coastline handles them as final sale.',
}

/** A W-9 is a PDF or a photo of the signed form; anything else can't be one. */
export const isW9File = (name: string) => /\.(pdf|png|jpe?g|heic)$/i.test(name)

/** The optional business step: payment terms, W-9 and returns, answered once so finance never has to chase them. */
export function BusinessCard({ supplier, value, onChange }: { supplier: Supplier; value: Partial<Business>; onChange: (b: Partial<Business>) => void }) {
  const [bad, setBad] = useState('')
  const set = (b: Partial<Business>) => onChange({ ...value, ...b })
  const pickFile = (name?: string) => {
    if (!name) return
    if (!isW9File(name)) { setBad(`“${name}” isn’t a W-9 we can read. Upload the signed form as a PDF, or a clear photo of it.`); return }
    setBad('')
    set({ w9: name })
  }
  const done = !!value.terms && !!value.w9 && !!value.returns

  return (
    <div className="card stack">
      <div className="panel-title"><h2>Business details</h2>{done ? <span className="pill ok">Done</span> : <span className="pill">3 quick answers</span>}</div>
      <p className="small-text muted">So Coastline’s finance team can pay you and handle returns without emailing you later.</p>

      <div>
        <p style={{ fontWeight: 600, marginBottom: 8 }}>Payment terms</p>
        <div className="row" role="radiogroup" aria-label="Payment terms">
          {TERMS.map((t) => <button key={t} className="chip" role="radio" aria-checked={value.terms === t} onClick={() => set({ terms: t })}>{t}{t === COASTLINE_TERMS ? ' (Coastline’s standard)' : ''}</button>)}
        </div>
        {value.terms && value.terms !== COASTLINE_TERMS && <p className="small-text muted" style={{ marginTop: 8 }}>Coastline pays {COASTLINE_TERMS} as standard. We’ll send your request for {value.terms} with your setup, and Dana answers when she approves you.</p>}
      </div>

      <div>
        <p style={{ fontWeight: 600, marginBottom: 8 }}>W-9</p>
        {value.w9 ? (
          <p className="ok-line"><Check size={14} /> {value.w9} on file for {supplier.name}. <button className="btn quiet small" onClick={() => set({ w9: undefined })}>Replace</button></p>
        ) : (
          <div className="row">
            <label className="btn secondary small" style={{ display: 'inline-block' }}>
              Upload your W-9
              <input type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.heic,application/pdf,image/*" onChange={(e) => pickFile(e.target.files?.[0]?.name)} />
            </label>
            <button className="btn quiet small" onClick={() => pickFile(`${supplier.id}_w9_signed.pdf`)}>Use a sample W-9 (demo)</button>
            <a className="btn quiet small" href="https://www.irs.gov/pub/irs-pdf/fw9.pdf" target="_blank" rel="noreferrer">Get a blank W-9 from the IRS</a>
          </div>
        )}
        {bad && <p className="err-line" role="alert">{bad}</p>}
      </div>

      <div>
        <p style={{ fontWeight: 600, marginBottom: 8 }}>Returns</p>
        <div className="choices three">
          {(Object.keys(RETURNS) as Business['returns'][]).map((k) => (
            <button key={k} className="choice" aria-pressed={value.returns === k} onClick={() => set({ returns: k })}>
              <b>{k === 'standard' ? 'Accept returns' : k === 'defective' ? 'Defective only' : 'No returns'}</b><span>{RETURNS[k]}</span>
            </button>
          ))}
        </div>
      </div>

      <SecurityNote>Your W-9 has your tax ID. Upload it here, never by email. In the real product it would be stored encrypted, and only Coastline’s finance team could open it.</SecurityNote>
    </div>
  )
}

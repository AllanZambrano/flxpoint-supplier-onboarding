# AI in the onboarding flow: MVP scope

For discussion. Nothing here is built yet, except the Dana card that already exists.

## The principle

**Code checks, AI handles judgment, and the supplier approves.**

- **Code handles anything with one right answer.** That's missing columns, `"$9.25"` → `9.25`, duplicate SKUs, EDI envelope rules, and the frequency check. Code is instant, free, and never wrong in a new way. Most of this already exists (`lib/feed.ts`, `lib/edi.ts`, `lib/api.ts`).
- **AI handles anything that needs reading or judgment.** That's what a column means, which price-list line matches which Shopify product, what "made to order, 2 wk lead" in a note implies, and turning a PDF or an email into rows.
- **AI never changes a cost, price or quantity silently.** Every AI change shows up as a before/after diff, and the supplier accepts it with one click. Money stays the supplier's decision, so a wrong guess can't go live.

## Status of the Dana AI card

It works, but no API key is connected, so it always falls back to the built-in summary. To switch it on, put `ANTHROPIC_API_KEY=...` in `app/.env.local` for local runs, or set it as a secret on the host at deploy time. The code already calls Claude Opus 5.5 with structured output and handles errors (503 when not connected, 429, 502). Since this is your key, you add it yourself; I don't handle keys.

## MVP candidates, ranked by speed won per hour of work

| # | Feature | Who it helps | Code or AI | Size |
|---|---|---|---|---|
| 1 | **"Fix it for me" on file problems.** One button applies every safe code fix (strip `$`, trim spaces, drop exact duplicates, convert text numbers). It then asks AI for the rest (e.g. "this column labelled `Whsl` is your cost"). Each change is shown as a row diff to accept. | Small brands, distributors | Code first, AI for what's left | S–M |
| 2 | **Read any price list.** Drop a PDF, a photo, or paste the email from your sales rep, and get the same rows a CSV would give. Saltmarsh's real situation is a price list sent by email. | Small brands (the slowest group today) | AI (vision/PDF), then the normal code checks | M |
| 3 | **Ask on every step.** A small box where the supplier asks "what's MAP?" or "my IT guy is out, can I skip this?". The answer draws on that step plus `research/flxpoint-docs.md`. Anything it can't answer becomes a message to Dana that includes the context. | Everyone; replaces the email back-and-forth | AI, with retrieval over our own docs | M |
| 4 | **EDI explainer and corrected file.** The fix is already done in code (`fix846`). AI adds one paragraph per rejected segment in the EDI team's terms, plus a downloadable corrected 846. | EDI teams | Code fix, AI explanation | S |
| 5 | **Smart matching for Shopify plus a price list.** Today matching works on name, scent and size heuristics. AI would handle the leftovers ("Sea Salt & Sage 8oz jar" ↔ "SSS-8 Classic") with a confidence score. The supplier confirms anything low-confidence. | Shopify brands | Code match first, AI for the rest | S |
| 6 | **Dana's AI card, switched on** (exists). Add one action: "send this fix list", which already lands in the demo inbox. | Dana | AI | XS (needs only the key) |

My pick for the MVP is **6, then 1, then 2**:
- **6** costs nothing but the key.
- **1** hits the moment where every file supplier gets stuck.
- **2** is the "wow" moment for a demo video: drop the PDF from the email and it's done. It's also the biggest time saver for the persona the brief says is slowest.

## How it would work (MVP)

- **One endpoint.** A single `/api/ai` Pages Function with a `task` field (`fix_rows`, `read_document`, `ask`, `explain_edi`, `diagnose`). It follows the same pattern as `server/diagnose.ts`: zod schema in, structured output out, low effort, and fallback to code-only on any error.
- **What gets sent.** Only headers plus the problem rows, capped at about 200. Never credentials, tokens, W-9s or whole files. This is the same rule as today: the AI sees issue titles, never secrets.
- **Shape of the output.** Always `{ changes: [{ row, field, from, to, why }] }` or `{ rows: [...] }`. The UI renders that as a diff, and nothing is applied without a click.
- **Cost control.** One call per upload, not per row. Results are cached by file hash. Before scaling, check token cost per supplier with real files. I'd measure that rather than guess.

## Out of scope for the MVP

- AI that talks to suppliers on its own (auto-emailing, auto-approving).
- AI changing prices without a click.
- Fine-tuning, a vector database, or agents. A plain call with our docs in the prompt is enough at this size.

## Decisions for Allan

1. Which key to use, and where it lives (local `.env.local` now, host secret at deploy).
2. Build 6 → 1 → 2, or a different order?
3. Should the demo video show AI live (needs the key on the deployed link), or the code fixes plus a short AI moment?

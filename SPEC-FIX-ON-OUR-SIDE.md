# Fix it on our side: clean-up rules for a supplier's EDI files

Today, when Summit's test 846 fails, all Coastline can do is email Summit's EDI team and wait. Summit has been stuck for 4 days and reminded twice. This change lets Coastline accept most of those problems itself, so the supplier doesn't have to change anything.

No AI. Each fix has exactly one right answer, so code does it.

## The idea

A **clean-up rule** is a small, named change Coastline applies to every file from one supplier, before Flxpoint's checks read it. The rules are switched on per supplier, are never global, and can always be switched off.

Rules fix future files too, not just the one on screen. That matters because an 846 isn't sent once: Summit's system sends a new one every day. Fixing today's file by hand would mean tomorrow's fails the same way.

## Which problems can be fixed on our side

| Check | What's wrong | Rule | Who decides |
|---|---|---|---|
| FLX-846-005 | CTT totals line | Remove the CTT line | **Safe.** The X12 standard allows it; only Flxpoint's parser rejects it. No data changes. |
| FLX-846-008 | A line Flxpoint doesn't read inside the item list (Summit: a DTM restock date) | Remove that line | **Safe.** Flxpoint ignores that data anyway. The card says what gets dropped ("restock dates"). |
| ENV-ISA15 | File marked production (P) during testing | Treat every file as a test file until Coastline takes them live | **Safe.** Flxpoint doesn't read ISA15 on supplier files (research/flxpoint-docs.md). We already know they're testing. |
| FLX-846-BIA | BIA02 says DD, Flxpoint expects MM | Read DD as MM | **Dana ticks it.** It's the label on the report, not any stock number or price, but it does change what the file says. |

**Never fixed on our side**, because only the supplier knows the answer:
- An item with no quantity (FLX-846-006).
- A wrong sender or receiver ID (ENV-ISA06, ENV-ISA08), or an unsupported version (ENV-GS08).
- Anything about the test order (TEST-850). Summit still has to answer it.

These stay as issues, and Dana's email covers them.

### Decision: Dana approves the BIA02 rule

Decided Dec 4: Dana ticks it herself, and Summit is told in the confirmation email. No quantity, SKU or price changes, and waiting for Summit's click would keep a stalled supplier stalled.

## What Dana sees

This goes in the supplier drawer's **Issues** tab, above the "Explain with AI" card, and only when at least one rule applies:

> **Fix 3 of these on our side**
> Summit's file is valid X12. Flxpoint is just stricter. We can accept it as is, for this file and every one after it.
> ✓ Remove the CTT totals line (line 28)
> ✓ Skip lines Flxpoint doesn't read (line 15: restock date under SN-448813; the date is dropped)
> ✓ Treat files as test files until you take Summit live (line 1)
> ☐ Read the report type DD as MM (line 4) — changes the report label, not stock or prices
> [Fix these for Summit] · Summit's EDI team doesn't need to change anything.

After Dana clicks:
- The file is checked again with the rules applied, and the fixed issues leave the list.
- A collapsed **"Handled on our side (3)"** list shows each rule, the line it touched, and a **Turn off** link.
- Viewing the file in Uploads still shows the original file. Lines a rule removed are greyed out, with the tooltip "Removed on our side: CTT totals line".
- The activity feed says "Dana turned on 3 clean-up rules for Summit's files".
- If no issues are left except the test order, Summit stops being "Stalled" and moves on to "Waiting on Summit: reply to test order". The "Explain with AI" card now writes only about what's left.
- A short confirmation email goes into the demo inbox for Summit: "We're accepting your file as is. You don't need to change your EDI setup. One thing left: reply to test order CL-TEST-850-001."

## What the supplier sees

On the supplier's EDI page (`Edi.tsx`), when Coastline has rules on, the test-846 check runs through them too. Anything handled shows one quiet line: "Coastline accepts 3 of these as is: CTT line, restock date line, test flag." It doesn't show as an error.

The supplier never turns rules on themselves. That stays Coastline's decision.

## Code

- **`lib/edi.ts`:**
  - Add `CLEANUPS`: `{ id, code, label, drops?: string, ask: boolean, apply }` for the four rules above.
  - Add `cleanFile(text, ruleIds)`, which returns `{ text, applied: { id, line }[] }` and recounts SE01.
  - Rewrite `fix846` as `cleanFile` with all rules plus the sender ID, so the supplier's "Send the corrected file" demo still works. Keep one copy of the logic.
- **`lib/data.ts`:** add `cleanups?: string[]` to `Supplier`, changed through the existing `update(id, patch)`.
- **`Account.tsx`:**
  - Read each upload through `cleanFile(text, s.cleanups)`.
  - Build the issues list from the cleaned file.
  - Add the new card and the "Handled on our side" list.
  - In `UploadView`, mark lines a rule removed.
- **`Edi.tsx`:** run the test-846 check through `cleanFile` when the supplier has rules on, and show the one quiet line.
- **Activity, inbox and stage:** use the existing `log`, `sendMail` and `update` helpers. No new state system.

## Tests

- **Summit's file with all 4 rules:** `read846` finds zero issues. The 5 items keep the same SKUs, quantities and costs as the corrected sample. SE01 is right.
- **Only the 3 safe rules:** only FLX-846-BIA is left.
- **A clean file:** no rule changes a single byte.
- **Never-fix checks:** a file with a missing quantity still reports FLX-846-006 with every rule on. A wrong ISA08 is still reported.
- **The supplier's corrected-file demo:** `fix846` output still passes. The existing test is kept.

## Demo moment for the video

Show Summit stalled for 4 days → Dana opens Issues → "Fix 3 of these on our side" → one click → Summit is unblocked and only the test order is left. Line for the video: "Summit's file was valid EDI. Flxpoint was just stricter. Instead of making their IT team change their setup, Coastline accepts it, for every future file, and can undo it anytime."

## Out of scope

- Rules for other EDI documents (855, 856, 810). Same pattern, later.
- Rules for CSV or API suppliers. Code already cleans those values.
- Rules Dana writes herself. The list is fixed and reviewed.
- Applying rules across all suppliers at once.

## Size and build order

About 1.5 to 2 hours with tests.

1. `cleanFile`, `CLEANUPS`, and `fix846` rewritten on top of them, with tests.
2. The `Supplier.cleanups` field, plus the re-read in `Account.tsx`.
3. The Issues tab card, the "Handled on our side" list, and greyed-out lines in the file view.
4. Activity, confirmation email, and the stage change.
5. The quiet line on the supplier side.
6. Browser run as Dana, then Opus review, then commit.

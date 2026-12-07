# Spec: start from the Google Sheet, remember matches, keep the demo, help bot

## 1. Start from the Google Sheet

**Problem:** a spreadsheet supplier uploads a CSV, fixes it, then moves the same data into a Google Sheet. That's double work, and the CSV is thrown away.

**New step 3 for "I keep products in a spreadsheet":**

1. **"Share your Google Sheet"** comes first, with the same 3 steps as today (Plain text, Anyone with the link, paste the link) and a **Check the sheet** button.
2. **We read the sheet for real.** A new server endpoint, `/api/sheet`, takes only the sheet ID and fetches `docs.google.com/spreadsheets/d/<id>/export?format=csv`. That's the same CSV link Flxpoint uses. No AI is involved.
   - If the sheet isn't shared, the supplier sees a plain message: "We can't open it. In Share, set General access to Anyone with the link."
   - Limits: 2 MB and 10 seconds.
   - **Use a demo sheet** loads the Ridgeline sample, so the demo works without Google.
3. **Matching and fixes stay exactly as today,** but on the sheet's rows.
   - **One-click answers** (safe option, retail as MAP, keep the newest row) become rules applied on every read, so the supplier doesn't fix them again.
   - **Typed or pasted values** (missing SKUs, quantities) are kept on Coastline's side. Under the save button: "We'll use these until your sheet has its own value. Add them to your sheet when you can."
4. **The "Keep your stock up to date" card shrinks** to the keep-it-current notice and "We'll read it every 4 hours". There's no second link to paste.
5. **"No Google Sheet? Upload a file instead"** leads to today's upload, then the folder or SFTP choice. That's for suppliers whose system exports files.

**Video and script:** the Ridgeline part becomes: paste sheet link → check → the same fixes. That's fewer clicks than today.

## 2. Remember column matches

- When a supplier confirms a match, we save it for that supplier, keyed by their column names.
- If the next sheet or file has the same columns, matching is instant: "Matched like last time". There's no AI call and no "Looks right" ticks.
- Different columns: the normal matching runs.

## 3. Keep the demo across a reload

- **Saved in the browser (localStorage):**
  - Dana's side: suppliers, statuses, activity, the inbox.
  - Each supplier's progress: step, path, product count, orders and tracking choices, business answers, contacts.
  - The saved column matches from #2.
- **Not saved:** half-finished work inside a step, such as an open fix card. After a reload, that step starts over, with the answers from earlier steps kept.
- **Reset demo** clears it all.

## 4. Fill-table fixes

- Typing during a paste: a pasted value only goes into a cell that's still empty.
- "Hide → Change" keeps what was typed in the table.
- The "(added here)" column is left out of the column dropdowns.

## 5. Help bot: "Ask a question"

- **Where:**
  - **Desktop:** an "Ask a question" box in the right-hand help panel, above "Questions? Ask Dana".
  - **Phones** (where that panel is hidden): a small "Ask a question" button at the bottom of the screen that opens the same box.
- **What it knows:** a short setup guide written from the Resources pages (connection methods, the 4 jobs, fields, Google Sheet setup, SFTP, common errors), plus the supplier's current step and Coastline's requirements (fields, update frequency, ship-within days). It does **not** see the supplier's file or sheet.
- **How it answers:**
  - Short, plain English, in "we" voice.
  - Each answer links to the matching Resources section.
  - If it doesn't know, or the question is about money, terms or approval: "That's one for Dana", with a **Send to Dana** button that drops the question into the demo inbox. It never makes up a policy.
- **AI:** Haiku with low effort, like the other features. Limits:
  - the last 6 messages only
  - 1,000 characters per message
  - questions about anything other than setup get a polite no
  - the same "an AI service (Anthropic)" line as elsewhere
- **Without a key:** the box says "Ask Dana instead" and shows the button. Nothing breaks.

## Order of work

1. Then 4. Then 2 and 3 together. Then 5.
2. Tests for:
   - the sheet endpoint: ID only, not shared, too big
   - saved matches
   - the help endpoint's input limits
3. A click-through on desktop and phone, then deploy.
4. Update the script and README.

## Open question

The demo sheet can be bundled (no real Google Sheet) or real. If you make a public Google Sheet from `ridgeline-distribution_inventory-feed_missing-skus.csv` and paste me its link, the demo reads a live Google Sheet. That's more convincing on video. Without it, I bundle the sample.

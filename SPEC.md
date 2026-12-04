# Supplier Onboarding Prototype: MVP spec

## 1. The problem

A retailer on Flxpoint can't sell a supplier's products until that supplier is connected as a **source**. Today that takes **2 days to 3 weeks**, and almost all of it is waiting.

The Saltmarsh email thread (17 days, still not live) shows why:

- **Wrong questions.** "Send a feed by FTP or API" to someone who has never heard of FTP.
- **Wrong person.** Theo does the website and is away a week, so everything waits.
- **Bad data found too late.** No SKUs, made-to-order items at qty 0, retail prices loaded as cost.
- **Nobody can answer on the spot.** "What's MAP?" "Is marking it fulfilled enough?"
- **Unsafe handling.** A Shopify key pasted into an email.

## 2. What "solved" means (their definition)

A supplier is done when the inventory feed is **live and mapped** (products, cost, price, quantity), and **orders out** and **tracking back** are both confirmed, with **no back-and-forth afterwards**. The score is supplier minutes in the flow.

## 3. The idea

One guided link replaces the email thread. Every question gets answered inside the flow, before it becomes an email.

## 4. What we build

Branded **Coastline Living · Powered by Flxpoint**. Desktop only. All data mocked. A switch at the top jumps between the retailer view and the supplier view.

### Retailer (Dana): two screens

1. **Invite a supplier:** name, email, required fields, update frequency, shipping expectations.
2. **Supplier list:** current step, who it's waiting on, days stalled, a nudge button, an approve button.

### Supplier: one link, five steps

1. **Welcome.** What Coastline needs, about how long it takes, and "send a step to a colleague" available from here on.
2. **How do you run your shop?** Shopify / files (spreadsheet or server) / API / EDI / a mix.
3. **Connect your products.** This is the core, and both full flows share one engine:

   **Show what's needed → take their data → suggest mapping → preview → fix list**

   - *Show what's needed:* a small example table of the fields Coastline asked for, with 2–3 sample rows, and a template to download for suppliers starting from nothing.
   - *Take their data as it is:* they upload the file they already have. No reformatting to a template. A "Use a sample file" button loads the Ridgeline or Saltmarsh file, so anyone opening the live link can try it in one click.
   - *Suggest mapping:* "Your Cost → Cost", "Qty Avail → Quantity", with a preview of their own products.
   - *Fix list:* problems in plain English, each with a one-click fix or a question.

   **Shopify path (Saltmarsh):** install the app (mocked, the key stays in the app). Products come in. Then the catch: "Shopify shows your retail prices. What do you charge Coastline?" They upload the price list, and it is matched to their Shopify products. Made-to-order items showing 0 get a question: "Always available, ships in 5–7 days?"

   **Files path (Ridgeline):** choose a Flxpoint-hosted server or their own. The sales rep sends the server details step to IT. Test the connection, with a plain-English error for wrong credentials. Then the engine above runs on their file.

   **Fix list for the Ridgeline file (6 checks):**
   - Quantity that isn't a number (`50+`, `In Stock`, `-3`, blank)
   - UPCs broken by Excel (`8.12E+11`): needs a re-export
   - The same SKU twice: keep the newest row
   - Cost higher than MSRP: probably a typo
   - Missing cost
   - A required column missing

4. **Orders and tracking.** How orders arrive and how tracking comes back, stated plainly and confirmed. Carriers, ship days, and MAP explained in one line ("the lowest price Coastline may advertise").
5. **Review and send.** Summary, submit. Dana approves, and the supplier shows as live.

### Placeholders

API, EDI and Mixed each get one screen: what that path will ask for, as a short checklist. No flow.

### AI

Mapping suggestions, price-list matching and fix suggestions. The file checks are real code running on the uploaded file. The "smart" matching is scripted for the sample files, so the demo is reliable.

## 5. Cut from the MVP

- Business step (W-9, payment terms, returns): optional in the brief
- Full API, EDI and Mixed flows
- Live AI calls
- Mobile layout
- Bundles handling (mentioned in the thread, not needed to prove the point)
- Real APIs, auth, billing, routing, languages: out of scope in the brief

## 6. Delivery

- React + Vite, static, deployed to Cloudflare Pages for the live link.
- A 5–10 minute video: Saltmarsh in minutes instead of 17 days, then Ridgeline (hand-off and fix list), then Dana's list.
- About 6 hours of build.

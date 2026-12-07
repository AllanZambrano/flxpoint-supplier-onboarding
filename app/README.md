# Coastline Living · Supplier onboarding (Powered by Flxpoint)

A working prototype of the onboarding link a Flxpoint customer (Coastline Living) sends to its suppliers, so each supplier connects products, orders and tracking in one sitting instead of weeks of email.

## Who it's for

- **Dana, Coastline's ops manager:** invites suppliers, sets what she needs, sees who's stuck and why, and approves.
- **Suppliers:** answer "How do you run your shop today?" and take the shortest path: Shopify, a spreadsheet (kept current in a Google Sheet that Flxpoint reads on a schedule, or files sent to a folder by SFTP), the API, EDI, or a mix.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173. On the sign-in page, choose Coastline team or Supplier and click **Fill in**. **Reset demo** in the footer starts over.

The AI features are optional. To turn them on, add `ANTHROPIC_API_KEY=...` to `.env.local`. Without a key, every step still works: PDFs and photos ask for a CSV instead, column matching falls back to choosing by hand, and Dana's email card uses a built-in summary.

## Where AI is used

All three use Claude Haiku, and code checks every answer before anyone sees it:

1. **Reading price lists:** from a PDF, a photo or a pasted email (`server/price-list.ts`). The supplier reviews the table before using it.
2. **Matching unusual columns:** for old-system exports (`server/columns.ts`). Price columns need a "Looks right" tick.
3. **Dana's follow-up email:** for a stuck supplier (`server/diagnose.ts`).

## What's real and what's mocked

- **Real:** file reading, column matching, validation and fixes, EDI 846 checks and clean-up rules, the AI calls, and the email templates (React Email).
- **Mocked, as the brief asks:** Shopify, reading the Google Sheet, SFTP, Flxpoint's API, sign-in, and sending email. Every email lands in the in-app demo inbox.

## Layout

- `src/`: the React app.
- `src/lib/`: logic and demo data.
- `src/emails/`: the email template.
- `server/`: the AI endpoints, shared by the Vite dev server and Cloudflare Pages Functions (`functions/api`).
- `public/samples/`: the sample files.

Tests: `npx vitest run`.

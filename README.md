# GST mismatch resolution workspace (prototype)

Large Indian companies flag purchase invoices that don't match GSTR-2B. This workspace turns each flagged mismatch into a case and takes it to resolution: rules explain the clear causes, an AI agent investigates the rest on request, and the GST executive approves every supplier email and makes every GST decision.

> Prototype with simulated data. The AI agent is a live model reading this simulated data. No GST portal, ERP or email connection. Nothing is filed.

User: Aditya Bansal, GST Executive at Aranya Home Products Ltd (fictional), one GSTIN, tax period November 2026. All people, companies and email addresses (example.com) are fictional.

## Run it

```bash
npm install
cp .env.example .env.local   # then put your key in .env.local
npm run dev
```

Open http://localhost:3000. Without a key the app works fully; Investigate sends the case to Manual review as "AI investigation unavailable".

### Environment variables

| Variable | Required | Default |
|---|---|---|
| `OPENAI_API_KEY` | For AI investigation | none |
| `OPENAI_MODEL` | No | `gpt-6.2-sol` |

Both are server-only. They are read only in `lib/server/openai.ts`, which imports `server-only`; they are never prefixed `NEXT_PUBLIC_`, logged, or returned in responses. The browser only calls `/api/investigate` and never sees the SDK or the key.

### Deploy to Vercel

Import the repository with default settings, add `OPENAI_API_KEY` (and optionally `OPENAI_MODEL`) under Project Settings, Environment Variables, and deploy. The investigate route runs on the Node.js runtime with `maxDuration = 60`, which every Vercel plan allows.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm test` | Vitest, no network calls (fake model client) |
| `npm run eval:agent` | Opt-in live run of the six unexplained cases against the real model. Costs money; not part of `npm test`. Reads `.env.local`. |

## Rate limits

`/api/investigate` allows 10 requests per IP (first `x-forwarded-for` address) per 10 minutes and 100 per hour per server instance, and returns 429 with `Retry-After` beyond that. The counters live in memory, so they reset whenever a serverless instance starts and are not shared between instances. Treat them as a brake on accidental spend, not a security control.

## What is simulated

- **ERP**: purchase register (books), purchase orders, goods receipts, vendor master, owners directory.
- **GST**: IMS records with their reported dates, supplier GSTR-1 filing status, GSTR-2B generation on Mon 14 Dec 2026 (and the "recomputed on the portal" step), GSTR-3B filing.
- **Email**: seeded threads the agent can read, outgoing digests and supplier emails, and seeded replies that arrive only after the related message was sent.
- **Clock**: starts Fri 11 Dec 2026, 09:30. "Advance one working day" sends today's digests at 10:00, moves to the next working day, delivers due replies, applies GST data changes (GSTR-2B on 14 Dec, a late GSTR-1 on 15 Dec) and re-runs the rules, raises reminders, and refreshes due-date flags. It stops on Fri 18 Dec ("End of simulated window"). "Reset demo" restores the seed data.
- IMS actions are export-only (CSV, illustrative layout). Nothing is submitted or filed.

Fixed settings (no settings screen): tax tolerance ₹10; reply window 2 working days; due soon from 3 working days before the GSTR-3B due date (20 Dec); digest at 10:00; AI budget 6 tool calls and 45 seconds.

## The AI agent

Investigation runs only when the user clicks Investigate (or Re-run, or Retry) on a case no rule explains. The route accepts exactly `{ caseId, asOf }`, rejects other origins, re-runs the rules, builds the data as of `asOf` from the shared seed modules and runs the agent:

- OpenAI Responses API, strict function tools, reasoning effort medium, 8,000 output tokens, `store: false`, one tool call per turn.
- Read-only tools: search and open purchase orders, goods receipts and email threads, and read a supplier's GSTR-1 filing status. Every tool requires a `reason`. No tool writes, sends or decides.
- Up to 6 tool calls, then a final call forced to `submit_findings`. Tool results are data; the system prompt tells the model to ignore instructions inside them.
- The server then verifies everything itself: each cited record must exist, have been returned in this run (or be the case's own record), contain every 3+ digit number in the stated fact, and, for emails, contain the quote verbatim. A support check per cause recomputes the tax gap from the server's records (for example 400 × ₹1,800 × 18% = ₹1,29,600). The owner must be named by the cited record field, match the directory or vendor master, and be on the team that owns the cause (the same mapping rules and hand-set causes use). Anything short of that goes to Manual review with a plain-words reason. There is no confidence score.
- Results are stored in the browser per case and simulated date. Investigate reuses a stored result; Re-run and Retry always call the route.

## Code map

| Path | Contents |
|---|---|
| `lib/seed/` | Company, suppliers, people, ERP and GST records, email threads, the 23 cases and seeded replies |
| `lib/core/` | Pure logic: dates, GSTIN, variance and availability, rules, owners, templates, the workflow reducer, CSV |
| `lib/ai/` | Tool schemas, tools, prompt, loop, verification |
| `lib/server/` | OpenAI client (server-only) and rate limiter |
| `app/api/investigate/route.ts` | The only server route |
| `lib/state/store.tsx` | React context and reducer persisted to localStorage |
| `components/`, `app/` | Worklist, case detail, approvals, close summary, email log |
| `tests/` | Vitest suites; `evals/` holds the opt-in live eval |

## Demo script (about 10 minutes)

Set `OPENAI_API_KEY` first (steps 5, 6 and 13 call the live model), then start with Reset demo. Case references are `GST-NOV26-nnn`; only the number is given below.

1. **Worklist (Fri 11 Dec).** Point out the banner and header: GSTIN, period, working days to the 14th and 20th, GSTR-2B not generated, Difference in open cases. Filter by Variance to show the four categories (AC1). Note the Difference column (supplier minus books).
2. **002, within tolerance.** Case detail shows Books ITC, supplier-reported GST and the ₹0.40 difference, and "This is for prioritisation only and does not determine ITC eligibility." (AC1).
3. **010, rule-based.** Cause panel shows rule "GSTIN differs from vendor master" with its records; owner Kunal Desai from the vendor master via the cause mapping (AC1, AC2). Its standard supplier email waits in Approvals (AC2).
4. **012, internal owner.** Rule "Goods received but invoice not booked"; owner Neha Kapoor (accounts payable). The standard follow-up is already queued for her 10:00 digest, with no approval (AC2).
5. **001, AI.** Click Investigate. The agent opens PO-4500-2231, GRN-77812 and thread TH-0412 and suggests "Part of the goods rejected at quality check". Show the support check (400 × ₹1,800 × 18% = ₹1,29,600), the verified evidence (click GRN-77812 to open it in the side panel), the trail, and the owner Rohan Mehta identified by the PO's buyer field (AC1, AC2). Click Confirm cause: the AI draft moves to Approvals (AC2).
6. **022 and 023, manual review.** Investigate 022 (no order, receipt or email) and 023 (books and goods receipt say 500, supplier says 450): both go to Manual review with a reason and Retry (AC1). On 022 pick "Not our invoice" with a reason: the mapped supplier owner and a standard email in Approvals.
7. **Approvals.** Select all standard supplier emails and approve them in bulk; approve the 001 AI draft (internal: "Joins the next digest") (AC2).
8. **Bulk decision.** Worklist, Needs my decision: AI cases' checkboxes are disabled with a reason. Select 002 to 009, set IMS action Accept with ITC "As per GSTR-2B" and one reason (AC3).
9. **Advance to Mon 14 Dec.** Email (simulated) shows the 11 Dec digests at 10:00 and replies that attached by case reference: 010, 012, 013, 016, 018 and 001 (Rohan: credit note next week). Those cases show "Reply received". GSTR-2B is generated (AC2, AC3).
10. **Advance to Tue 15 Dec.** 015: the supplier filed GSTR-1 after the cut-off, so it is flagged "New GST data", keeps its rule cause and shows "Not in this period's GSTR-2B". 014 gets an automatic reminder in Neha's next digest; 017's supplier reminder waits in Approvals (AC2, AC3).
11. **001 decisions.** Set IMS action Accept with a reason: the case stays open, and because GSTR-2B was already generated it now needs a recompute. Set ITC to claim to a custom ₹1,94,400 (the 600 accepted rolls) with a reason; a figure above the GSTR-2B amount of ₹3,24,000 is refused. Mark resolved with a note: the IMS action is unchanged (AC3).
12. **Advance to Wed 16 Dec.** Open cases show "Due soon"; 014's reply arrives after the reminder. Defer 015 with a reason (AC3).
13. **Override.** Investigate 020 and use Change cause instead of Confirm; the history records the override with your reason (AC3).
14. **Close summary.** Open cases by status, deferred cases with reasons, ITC per GSTR-2B against ITC to claim and ITC deferred, and the checklist with "Recompute GSTR-2B on the portal before filing": click Simulate: GSTR-2B recomputed on the portal. Export IMS actions (CSV). Click Simulate: GSTR-3B filed outside the workspace: November becomes read-only and 015 opens in December as "Carried from Nov 2026", with its history (AC3).
15. **History.** On 001, the history shows the AI suggestion with its evidence, your confirmation, the digest and reply, the IMS action, ITC and resolution, each with who acted and the simulated time (AC3).

## Acceptance criteria map

| AC bullet | Screen | Cases |
|---|---|---|
| AC1 variance category on every case | Worklist (Variance column and filter), case detail | all |
| AC1 within tolerance, no root cause, prioritisation note | Case detail | 002 to 009 |
| AC1 rule cause with the rule's name | Case detail, cause panel | 010, 011 (GSTIN), 012 to 014 (GRN), 015 to 017 (GSTR-1), 018 (duplicate) |
| AC1 AI cause with source records | Case detail, cause panel and side panel | 001, 019, 020, 021 |
| AC1 no support or conflicting records go to manual review | Worklist Manual review, case detail | 022, 023 |
| AC2 rule cases go to the mapped owner | Case detail, owner panel | 010 to 018 |
| AC2 AI suggests the owner with the identifying record | Case detail, cause and owner panels | 001 (PO buyer), 020 (books "booked by"), 021 (email sender) |
| AC2 internal rule follow-ups go out automatically | Email (simulated), digests | 012, 013, 014 |
| AC2 AI drafts and supplier emails only after approval | Approvals | 001, 010, 011, 015 to 018 |
| AC2 reminders: internal automatic, supplier queued | Email (simulated), Approvals | 014, 017 |
| AC3 resolution status separate from IMS action | Case detail, resolution and IMS panels | 001 |
| AC3 only the user sets IMS action and ITC, with reasons | Case detail, bulk bar | 001, 002 to 009 |
| AC3 bulk for within-tolerance and rule cases | Worklist bulk bar | 002 to 009, 010 to 018 |
| AC3 IMS action does not close; closing does not change IMS | Case detail | 001 |
| AC3 resolved only by the user with a note | Case detail, bulk bar | any |
| AC3 deferred cases carry over with history | Close summary, December worklist | 015 |
| AC3 due-soon flag | Worklist and case detail | all open cases from 16 Dec |
| AC3 full history with actor and simulated time | Case detail, history | 001, 020 |

## Changes from the brief, and why

- **OpenAI instead of Anthropic.** At the product owner's request: `OPENAI_API_KEY` and `OPENAI_MODEL` (default `gpt-6.2-sol`) on the Responses API.
- **No temperature.** `gpt-6.2-sol` is a reasoning model and whether it accepts `temperature` is unverified; determinism comes from medium reasoning effort, strict schemas and server-side verification instead.
- **"Difference (supplier − books)" instead of "ITC in open cases".** At the product owner's request: the worklist shows only the signed difference and the header sums open differences, the case detail shows Books ITC and supplier-reported GST side by side, and the close summary adds Books ITC.
- **Clock stops at Fri 18 Dec**, the last working day before the 20 Dec due date, at the product owner's request.
- **Cause set by hand** uses the mapped owner and a standard template that waits in Approvals (product owner's choice); only rule-based internal follow-ups are automatic.
- **Cache Components is off** in `next.config.ts`, because Next.js 16 does not allow the `runtime = 'nodejs'` export with it.
- **Rules re-run but causes stay.** A GST data change after case creation sets "New GST data" and keeps the original cause; the route judges eligibility as of case creation, so 015 stays rule-explained after its late filing.
- **A missing Origin header gets 403**, the same as a foreign one.
- **"Workspace (automatic)" actor** for digests, reminders, GSTR-2B events and AI outages, so history never credits the AI agent with something it did not do.
- **Open cases with nothing pending sit in Needs my decision** (for example after a draft is discarded), so no case is left without a queue.
- **The investigation cache survives Reset**, to avoid paying for the same investigation twice; Retry behaves like Re-run and always calls the route. Outage results (unavailable, timeout, rate limited) are never cached.
- **The agent gets the internal owners directory** in its first message, so it can give an owner email the server can verify.
- **Support checks use only evidence the model marks as supporting.** A cited email message counts as covering its opened thread. An opened but uncited record gives `weak_evidence`.
- **ITC deferred** is Books ITC on deferred cases not claimed this period.
- **Small guards:** filing is simulated only after GSTR-2B exists; Advance and Reset are disabled while an investigation runs; the bulk IMS action can leave ITC unchanged; CSV headers are labelled "(illustrative)".
- The 001 reply comes from Rohan Mehta, passing on the supplier's credit note, so it fits the internal owner flow.

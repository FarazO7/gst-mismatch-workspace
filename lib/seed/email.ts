// Seeded email threads the agent can search. All addresses are on example.com.
import type { EmailMessage, EmailThread, Person, Vendor } from "@/lib/types";
import { P, V } from "./master";

type Party = { name: string; email: string };
const party = (x: Person | Vendor): Party =>
  x.record_type === "person" ? { name: x.name, email: x.email } : { name: x.contact_name, email: x.contact_email };

interface ThreadSeed {
  id: string;
  subject: string;
  vendor: Vendor;
  po: string | null;
  invoice: string | null;
  messages: { at: string; from: Person | Vendor; to: Person | Vendor; body: string }[];
}

const SEEDS: ThreadSeed[] = [
  {
    id: "TH-0412",
    subject: "PO-4500-2231: 400 rolls rejected at Manesar QC",
    vendor: V.saffron,
    po: "PO-4500-2231",
    invoice: "SFP/2026-27/1187",
    messages: [
      {
        at: "2026-11-09 11:20",
        from: P.rohan,
        to: V.saffron,
        body:
          "Hi Meera,\n\nOur quality team at the Manesar plant rejected 400 of the 1,000 printed laminate rolls delivered against PO-4500-2231 (GRN-77812) for print misregistration. Only 600 rolls were accepted.\n\nPlease let us know how the 400 rolls will be settled: replacement, return for credit, or a credit note against invoice SFP/2026-27/1187.\n\nRegards,\nRohan Mehta\nProcurement, Aranya Home Products",
      },
    ],
  },
  {
    id: "TH-0388",
    subject: "PO-4500-2198 pouches: dispatch schedule",
    vendor: V.saffron,
    po: "PO-4500-2198",
    invoice: null,
    messages: [
      { at: "2026-09-18 10:05", from: V.saffron, to: P.rohan, body: "Dear Rohan,\n\nThe 20,000 stand-up pouches on PO-4500-2198 will be dispatched on 25 September.\n\nRegards,\nMeera Kulkarni" },
      { at: "2026-09-18 12:30", from: P.rohan, to: V.saffron, body: "Thanks Meera. Please send the delivery challan with the truck.\n\nRohan" },
    ],
  },
  {
    id: "TH-0451",
    subject: "PO-4500-2290: 50 jars short-shipped",
    vendor: V.chinar,
    po: "PO-4500-2290",
    invoice: "CG-2627-0611",
    messages: [
      {
        at: "2026-11-30 10:05",
        from: P.shalini,
        to: V.chinar,
        body: "Hi Farah,\n\nWe received only 150 of the 200 jars ordered on PO-4500-2290, but invoice CG-2627-0611 bills all 200. When will the remaining 50 reach our Manesar plant?\n\nThanks,\nShalini Iyer",
      },
      {
        at: "2026-12-02 16:40",
        from: V.chinar,
        to: P.shalini,
        body: "Dear Shalini,\n\nApologies for the short shipment. The 50 missing jars will be dispatched as a replacement on 22 December 2026, and we will send the delivery challan with them.\n\nRegards,\nFarah Qureshi\nChinar Glassworks",
      },
    ],
  },
  {
    id: "TH-0433",
    subject: "Invoice CG-2627-0566: copy for your records",
    vendor: V.chinar,
    po: "PO-4500-2251",
    invoice: "CG-2627-0566",
    messages: [
      { at: "2026-11-18 14:00", from: V.chinar, to: P.neha, body: "Dear Neha,\n\nPlease find attached invoice CG-2627-0566 for 400 glass candle holders against PO-4500-2251.\n\nRegards,\nFarah Qureshi" },
    ],
  },
  {
    id: "TH-0447",
    subject: "PO-4500-2296 brackets: revised rate",
    vendor: V.mahanadi,
    po: "PO-4500-2296",
    invoice: null,
    messages: [
      {
        at: "2026-11-17 15:10",
        from: V.mahanadi,
        to: P.rohan,
        body: "Dear Rohan,\n\nBecause of the increase in hot-rolled coil prices, we need to revise the rate for PO-4500-2296 from ₹400 to ₹420 per unit.\n\nRegards,\nSubhashree Pattnaik\nMahanadi Metal Pressings",
      },
      {
        at: "2026-11-18 09:45",
        from: P.rohan,
        to: V.mahanadi,
        body: "Hi Subhashree,\n\nConfirming the revised rate of ₹420 per unit for all 500 brackets on PO-4500-2296. Please invoice at the revised rate.\n\nRohan Mehta",
      },
    ],
  },
  {
    id: "TH-0392",
    subject: "PO-4500-2179 towel rails: dispatch",
    vendor: V.mahanadi,
    po: "PO-4500-2179",
    invoice: null,
    messages: [
      { at: "2026-09-10 16:00", from: V.mahanadi, to: P.rohan, body: "Dear Rohan,\n\nThe 1,000 steel towel rails on PO-4500-2179 are ready for dispatch on 15 September.\n\nRegards,\nSubhashree Pattnaik" },
    ],
  },
  {
    id: "TH-0458",
    subject: "Invoice GHT/26-27/0702 not in IMS",
    vendor: V.godavari,
    po: "PO-4500-2301",
    invoice: "GHT/26-27/0702",
    messages: [
      {
        at: "2026-12-03 11:15",
        from: P.neha,
        to: V.godavari,
        body: "Dear Lakshmi,\n\nInvoice GHT/26-27/0702 dated 28 November is in our books, but we cannot see it in IMS for November. Can you confirm when it will be reported?\n\nRegards,\nNeha Kapoor\nAccounts Payable, Aranya Home Products",
      },
      {
        at: "2026-12-04 17:20",
        from: V.godavari,
        to: P.neha,
        body: "Dear Neha,\n\nThe goods left our warehouse on 2 December, so our accounts team will report invoice GHT/26-27/0702 in our December 2026 GSTR-1, not November.\n\nRegards,\nLakshmi Reddy\nGodavari Home Textiles",
      },
    ],
  },
  {
    id: "TH-0301",
    subject: "PO-4500-2102 office chairs: installation",
    vendor: V.satluj,
    po: "PO-4500-2102",
    invoice: null,
    messages: [
      { at: "2026-08-27 12:00", from: V.satluj, to: P.shalini, body: "Dear Shalini,\n\nOur team will install the 40 office chairs at your Gurugram office on 29 August.\n\nRegards,\nGurmeet Bains" },
    ],
  },
  {
    id: "TH-0449",
    subject: "Invoice NP/2627/0455: quantity check",
    vendor: V.narmada,
    po: "PO-4500-2288",
    invoice: "NP/2627/0455",
    messages: [
      {
        at: "2026-12-01 10:30",
        from: P.neha,
        to: V.narmada,
        body: "Dear Hetal,\n\nOur goods receipt shows 500 boxes received against PO-4500-2288, but your invoice NP/2627/0455 bills 450 boxes at ₹520. Please check.\n\nRegards,\nNeha Kapoor",
      },
      {
        at: "2026-12-02 12:15",
        from: V.narmada,
        to: P.neha,
        body: "Dear Neha,\n\nWe shipped only 450 boxes against PO-4500-2288. Our dispatch records show 450, so the invoice is correct.\n\nRegards,\nHetal Shah\nNarmada Plastoware",
      },
    ],
  },
  {
    id: "TH-0371",
    subject: "PO-4500-2209 laundry baskets: colours",
    vendor: V.narmada,
    po: "PO-4500-2209",
    invoice: null,
    messages: [
      { at: "2026-09-25 10:00", from: P.rohan, to: V.narmada, body: "Hi Hetal,\n\nPlease supply the 1,200 laundry baskets on PO-4500-2209 in grey and white only.\n\nRohan" },
    ],
  },
];

export const THREADS: EmailThread[] = SEEDS.map((s) => ({
  record_type: "email_thread",
  record_id: s.id,
  subject: s.subject,
  supplier_gstin: s.vendor.gstin,
  po_number: s.po,
  invoice_number: s.invoice,
}));

export const MESSAGES: EmailMessage[] = SEEDS.flatMap((s) =>
  s.messages.map((m, i) => {
    const from = party(m.from);
    return {
      record_type: "email_message" as const,
      record_id: `EM-${s.id.slice(3)}-${i + 1}`,
      thread_id: s.id,
      from_name: from.name,
      from_email: from.email,
      to_email: party(m.to).email,
      sent_at: m.at,
      subject: i === 0 ? s.subject : `Re: ${s.subject}`,
      body: m.body,
    };
  }),
);

// The 23 mismatches the reconciliation software flagged for November 2026.
import { P, V } from "./master";

export interface CaseSeed {
  ref: string;
  booksId?: string;
  imsId?: string;
}

export const CASE_SEEDS: CaseSeed[] = [
  { ref: "GST-NOV26-001", booksId: "PR-5101", imsId: "IMS-7101" }, // AI: partial acceptance
  { ref: "GST-NOV26-002", booksId: "PR-5102", imsId: "IMS-7102" }, // within tolerance
  { ref: "GST-NOV26-003", booksId: "PR-5103", imsId: "IMS-7103" },
  { ref: "GST-NOV26-004", booksId: "PR-5104", imsId: "IMS-7104" },
  { ref: "GST-NOV26-005", booksId: "PR-5105", imsId: "IMS-7105" },
  { ref: "GST-NOV26-006", booksId: "PR-5106", imsId: "IMS-7106" },
  { ref: "GST-NOV26-007", booksId: "PR-5107", imsId: "IMS-7107" },
  { ref: "GST-NOV26-008", booksId: "PR-5108", imsId: "IMS-7108" },
  { ref: "GST-NOV26-009", booksId: "PR-5109", imsId: "IMS-7109" },
  { ref: "GST-NOV26-010", imsId: "IMS-7110" }, // rule 1: GSTIN differs
  { ref: "GST-NOV26-011", imsId: "IMS-7111" },
  { ref: "GST-NOV26-012", imsId: "IMS-7112" }, // rule 2: goods received, not booked
  { ref: "GST-NOV26-013", imsId: "IMS-7113" },
  { ref: "GST-NOV26-014", imsId: "IMS-7114" },
  { ref: "GST-NOV26-015", booksId: "PR-5112" }, // rule 3: GSTR-1 not filed (files late on 15 Dec)
  { ref: "GST-NOV26-016", booksId: "PR-5113" },
  { ref: "GST-NOV26-017", booksId: "PR-5114" },
  { ref: "GST-NOV26-018", imsId: "IMS-7117" }, // rule 4: uploaded twice
  { ref: "GST-NOV26-019", booksId: "PR-5116", imsId: "IMS-7118" }, // AI: partial delivery
  { ref: "GST-NOV26-020", booksId: "PR-5117", imsId: "IMS-7119" }, // AI: rate revision
  { ref: "GST-NOV26-021", booksId: "PR-5118" }, // AI: later-period report
  { ref: "GST-NOV26-022", imsId: "IMS-7120" }, // manual review: not our invoice
  { ref: "GST-NOV26-023", booksId: "PR-5119", imsId: "IMS-7121" }, // manual review: conflicting evidence
];

export interface SeededReply {
  id: string;
  caseRef: string;
  /** Counts from the first message actually sent, or from the reminder. */
  trigger: "first_send" | "reminder";
  afterWorkingDays: number;
  from: { name: string; email: string };
  actor: "owner" | "supplier";
  body: string;
}

const supplier = (v: { contact_name: string; contact_email: string }) => ({ name: v.contact_name, email: v.contact_email });
const person = (p: { name: string; email: string }) => ({ name: p.name, email: p.email });

export const SEEDED_REPLIES: SeededReply[] = [
  {
    id: "R-001",
    caseRef: "GST-NOV26-001",
    trigger: "first_send",
    afterWorkingDays: 1,
    from: person(P.rohan),
    actor: "owner",
    body: "Hi Aditya,\n\nI spoke to Meera at Saffron Flexi. They will issue a credit note for the 400 rejected rolls next week, so no replacement is coming.\n\nRohan",
  },
  {
    id: "R-010",
    caseRef: "GST-NOV26-010",
    trigger: "first_send",
    afterWorkingDays: 1,
    from: supplier(V.tarang),
    actor: "supplier",
    body: "Dear Aditya,\n\nWe billed invoice TP/26-27/1004 from our Maharashtra registration by mistake. We will amend it to our Gujarat GSTIN through GSTR-1A.\n\nRegards,\nKunal Desai",
  },
  {
    id: "R-012",
    caseRef: "GST-NOV26-012",
    trigger: "first_send",
    afterWorkingDays: 1,
    from: person(P.neha),
    actor: "owner",
    body: "Hi Aditya,\n\nNC/2026/0915 is booked now against GRN-77901. It was waiting for the signed delivery challan.\n\nNeha",
  },
  {
    id: "R-013",
    caseRef: "GST-NOV26-013",
    trigger: "first_send",
    afterWorkingDays: 1,
    from: person(P.neha),
    actor: "owner",
    body: "Hi Aditya,\n\nIBW-26-1498 is booked now. The invoice copy had gone to the Gurugram front desk instead of accounts payable.\n\nNeha",
  },
  {
    id: "R-014",
    caseRef: "GST-NOV26-014",
    trigger: "reminder",
    afterWorkingDays: 1,
    from: person(P.neha),
    actor: "owner",
    body: "Hi Aditya,\n\nSorry for the delay. MCW/1127/2026 is booked now; it was on hold for a rate check.\n\nNeha",
  },
  {
    id: "R-016",
    caseRef: "GST-NOV26-016",
    trigger: "first_send",
    afterWorkingDays: 1,
    from: supplier(V.dhauladhar),
    actor: "supplier",
    body: "Dear Aditya,\n\nOur November GSTR-1 is delayed because we changed accountants. We will file it by 18 December.\n\nRegards,\nAnkit Thakur",
  },
  {
    id: "R-018",
    caseRef: "GST-NOV26-018",
    trigger: "first_send",
    afterWorkingDays: 1,
    from: supplier(V.vindhya),
    actor: "supplier",
    body: "Dear Aditya,\n\nConfirmed: invoice VC/NOV/0241 was uploaded twice by mistake. We will remove the duplicate through GSTR-1A.\n\nRegards,\nRahul Choudhary",
  },
];

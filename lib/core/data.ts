// Read-only access to the simulated systems as of a date.
// Seeded events (late filing, late IMS upload) are just dates on the records.
import { MESSAGES, THREADS } from "@/lib/seed/email";
import { PEOPLE, VENDORS } from "@/lib/seed/master";
import { BOOKS, GRNS, IMS, NOV_GSTR1_FILED_ON, POS } from "@/lib/seed/records";
import type { CaseSeed } from "@/lib/seed/cases";
import type {
  AnyRecord,
  BooksRecord,
  EmailMessage,
  EmailThread,
  FilingStatusRecord,
  ImsRecord,
  RecordType,
  Vendor,
} from "@/lib/types";
import { panOf } from "./gstin";

export const imsAsOf = (asOf: string) => IMS.filter((r) => r.reported_on <= asOf);
export const grnsAsOf = (asOf: string) => GRNS.filter((g) => g.received_on <= asOf);
export const messagesAsOf = (asOf: string) => MESSAGES.filter((m) => m.sent_at.slice(0, 10) <= asOf);

export function threadsAsOf(asOf: string): EmailThread[] {
  const live = new Set(messagesAsOf(asOf).map((m) => m.thread_id));
  return THREADS.filter((t) => live.has(t.record_id));
}

export function threadMessages(threadId: string, asOf: string): EmailMessage[] {
  return messagesAsOf(asOf).filter((m) => m.thread_id === threadId);
}

const KNOWN_GSTINS = new Set(Object.keys(NOV_GSTR1_FILED_ON));

export function filingStatus(gstin: string, period: string, asOf: string): FilingStatusRecord | undefined {
  if (!KNOWN_GSTINS.has(gstin)) return undefined;
  const filedOn = period === "2026-11" ? NOV_GSTR1_FILED_ON[gstin] : null;
  const filed = !!filedOn && filedOn <= asOf;
  return {
    record_type: "filing_status",
    record_id: `FS-${gstin}-${period}`,
    supplier_gstin: gstin,
    period,
    return_type: "GSTR-1",
    status: filed ? "Filed" : "Not filed",
    filed_on: filed ? filedOn : null,
  };
}

/** Finds any record by type and ID, as it stands on `asOf`. */
export function findRecord(type: RecordType, id: string, asOf: string): AnyRecord | undefined {
  switch (type) {
    case "books_record":
      return BOOKS.find((r) => r.record_id === id);
    case "ims_record":
      return imsAsOf(asOf).find((r) => r.record_id === id);
    case "purchase_order":
      return POS.find((r) => r.record_id === id);
    case "goods_receipt":
      return grnsAsOf(asOf).find((r) => r.record_id === id);
    case "filing_status": {
      const m = /^FS-([0-9A-Z]{15})-(\d{4}-\d{2})$/.exec(id);
      return m ? filingStatus(m[1], m[2], asOf) : undefined;
    }
    case "email_thread":
      return threadsAsOf(asOf).find((r) => r.record_id === id);
    case "email_message":
      return messagesAsOf(asOf).find((r) => r.record_id === id);
    case "vendor":
      return VENDORS.find((r) => r.record_id === id);
    case "person":
      return PEOPLE.find((r) => r.record_id === id);
  }
}

/** Vendor master entry by GSTIN, or by PAN for another registration of the same supplier. */
export function vendorFor(gstin: string): Vendor | undefined {
  return VENDORS.find((v) => v.gstin === gstin) ?? VENDORS.find((v) => v.pan === panOf(gstin));
}

export interface CaseRecords {
  books?: BooksRecord;
  ims?: ImsRecord;
  gstin: string;
  invoiceNumber: string;
  supplierName: string;
}

/** The case's own books and IMS records. A books-only case picks up an IMS record that appears later. */
export function caseRecords(seed: Pick<CaseSeed, "booksId" | "imsId">, asOf: string): CaseRecords {
  const books = seed.booksId ? BOOKS.find((r) => r.record_id === seed.booksId) : undefined;
  const ims = seed.imsId
    ? imsAsOf(asOf).find((r) => r.record_id === seed.imsId)
    : books && imsAsOf(asOf).find((r) => r.supplier_gstin === books.supplier_gstin && r.invoice_number === books.invoice_number);
  const base = (books ?? IMS.find((r) => r.record_id === seed.imsId))!;
  return {
    books,
    ims,
    gstin: base.supplier_gstin,
    invoiceNumber: base.invoice_number,
    supplierName: base.supplier_name,
  };
}

/** Does this record belong to the supplier (same GSTIN or PAN)? */
export function belongsToSupplier(record: AnyRecord, gstin: string): boolean {
  const pan = panOf(gstin);
  const g =
    record.record_type === "email_message"
      ? THREADS.find((t) => t.record_id === record.thread_id)?.supplier_gstin
      : record.record_type === "vendor"
        ? record.gstin
        : record.record_type === "person"
          ? undefined
          : record.supplier_gstin;
  return !!g && (g === gstin || panOf(g) === pan);
}

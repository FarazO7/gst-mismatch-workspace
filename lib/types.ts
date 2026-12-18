// Record shapes for the simulated ERP, GST and email systems.
// Field names are snake_case because tools return these records as they are.

export type Team = "supplier" | "accounts_payable" | "warehouse" | "procurement";
export type RuleId = "gstin_differs" | "grn_not_booked" | "gstr1_not_filed" | "duplicate_upload";
export const CAUSE_CATEGORIES = [
  "partial_acceptance_quality_rejection",
  "partial_delivery_replacement_pending",
  "rate_revised_after_po",
  "supplier_reporting_later_period",
  "invoice_not_ours",
  "other",
] as const;
export type CauseCategory = (typeof CAUSE_CATEGORIES)[number];

export type RecordType =
  | "books_record"
  | "ims_record"
  | "purchase_order"
  | "goods_receipt"
  | "filing_status"
  | "email_thread"
  | "email_message"
  | "vendor"
  | "person";

export interface RecordRef {
  record_type: RecordType;
  record_id: string;
}

interface InvoiceValues {
  supplier_name: string;
  supplier_gstin: string;
  invoice_number: string;
  invoice_date: string;
  taxable_value: number;
  tax_rate: number; // percent
  igst: number;
  cgst: number;
  sgst: number;
}

export interface BooksRecord extends InvoiceValues {
  record_type: "books_record";
  record_id: string;
  po_number: string | null;
  booked_by: string;
  booked_on: string;
}

export interface ImsRecord extends InvoiceValues {
  record_type: "ims_record";
  record_id: string;
  reported_on: string;
}

export interface PurchaseOrder {
  record_type: "purchase_order";
  record_id: string; // the PO number
  supplier_name: string;
  supplier_gstin: string;
  po_date: string;
  item: string;
  quantity: number;
  unit: string;
  rate: number;
  tax_rate: number;
  value: number;
  buyer: string;
}

export interface GoodsReceipt {
  record_type: "goods_receipt";
  record_id: string;
  po_number: string;
  supplier_gstin: string;
  received_on: string;
  location: string;
  received_qty: number;
  accepted_qty: number;
  rejected_qty: number;
  remarks: string;
  received_by: string;
}

export interface FilingStatusRecord {
  record_type: "filing_status";
  record_id: string;
  supplier_gstin: string;
  period: string;
  return_type: "GSTR-1";
  status: "Filed" | "Not filed";
  filed_on: string | null;
}

export interface EmailMessage {
  record_type: "email_message";
  record_id: string;
  thread_id: string;
  from_name: string;
  from_email: string;
  to_email: string;
  sent_at: string; // "YYYY-MM-DD HH:MM"
  subject: string;
  body: string;
}

export interface EmailThread {
  record_type: "email_thread";
  record_id: string;
  subject: string;
  supplier_gstin: string;
  po_number: string | null;
  invoice_number: string | null;
}

export interface Vendor {
  record_type: "vendor";
  record_id: string;
  name: string;
  gstin: string;
  pan: string;
  state: string;
  contact_name: string;
  contact_email: string;
}

export interface Person {
  record_type: "person";
  record_id: string;
  name: string;
  team: Team | "tax";
  role: string;
  email: string;
  location: string;
}

export type AnyRecord =
  | BooksRecord
  | ImsRecord
  | PurchaseOrder
  | GoodsReceipt
  | FilingStatusRecord
  | EmailMessage
  | EmailThread
  | Vendor
  | Person;

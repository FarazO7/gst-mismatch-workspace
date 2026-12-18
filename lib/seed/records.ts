// Simulated ERP and GST records. Amounts in rupees; tax_rate in percent.
import { round2 } from "@/lib/core/format";
import type { BooksRecord, GoodsReceipt, ImsRecord, PurchaseOrder, Vendor } from "@/lib/types";
import { OTHER_GSTINS, P, V } from "./master";

type Taxes = { igst: number; cgst: number; sgst: number };

// Haryana suppliers charge CGST and SGST; others charge IGST.
function taxesFor(gstin: string, taxable: number, rate: number): Taxes {
  if (gstin.startsWith("06")) {
    const half = round2((taxable * rate) / 200);
    return { igst: 0, cgst: half, sgst: half };
  }
  return { igst: round2((taxable * rate) / 100), cgst: 0, sgst: 0 };
}

interface Inv {
  v: Vendor;
  gstin?: string; // when billed from another registration
  invoice: string;
  date: string;
  taxable: number;
  rate: number;
  taxes?: Taxes; // explicit amounts for rounding differences
}

function books(id: string, i: Inv & { po?: string; bookedOn: string }): BooksRecord {
  const gstin = i.gstin ?? i.v.gstin;
  return {
    record_type: "books_record",
    record_id: id,
    supplier_name: i.v.name,
    supplier_gstin: gstin,
    invoice_number: i.invoice,
    invoice_date: i.date,
    taxable_value: i.taxable,
    tax_rate: i.rate,
    ...(i.taxes ?? taxesFor(gstin, i.taxable, i.rate)),
    po_number: i.po ?? null,
    booked_by: P.neha.name,
    booked_on: i.bookedOn,
  };
}

function ims(id: string, i: Inv & { reportedOn: string }): ImsRecord {
  const gstin = i.gstin ?? i.v.gstin;
  return {
    record_type: "ims_record",
    record_id: id,
    supplier_name: i.v.name,
    supplier_gstin: gstin,
    invoice_number: i.invoice,
    invoice_date: i.date,
    taxable_value: i.taxable,
    tax_rate: i.rate,
    ...(i.taxes ?? taxesFor(gstin, i.taxable, i.rate)),
    reported_on: i.reportedOn,
  };
}

const t = (igst: number, cgst = 0, sgst = 0): Taxes => ({ igst, cgst, sgst });

export const BOOKS: BooksRecord[] = [
  books("PR-5101", { v: V.saffron, invoice: "SFP/2026-27/1187", date: "2026-11-06", taxable: 1080000, rate: 18, po: "PO-4500-2231", bookedOn: "2026-11-12" }),
  books("PR-5102", { v: V.aravali, invoice: "ALP/1123/26-27", date: "2026-11-12", taxable: 52400, rate: 18, bookedOn: "2026-11-15" }),
  books("PR-5103", { v: V.saffron, invoice: "SFP/2026-27/1203", date: "2026-11-14", taxable: 236500, rate: 18, bookedOn: "2026-11-17" }),
  books("PR-5104", { v: V.neelgiri, invoice: "NC/2026/0877", date: "2026-11-13", taxable: 88000, rate: 5, bookedOn: "2026-11-16" }),
  books("PR-5105", { v: V.indus, invoice: "IBW-26-1442", date: "2026-11-16", taxable: 145000, rate: 18, bookedOn: "2026-11-19" }),
  books("PR-5106", { v: V.vindhya, invoice: "VC/NOV/0219", date: "2026-11-17", taxable: 312000, rate: 5, bookedOn: "2026-11-20" }),
  books("PR-5107", { v: V.chinar, invoice: "CG-2627-0566", date: "2026-11-18", taxable: 74800, rate: 18, po: "PO-4500-2251", bookedOn: "2026-11-20" }),
  books("PR-5108", { v: V.mahanadi, invoice: "MMP/2627/318", date: "2026-11-19", taxable: 205300, rate: 18, bookedOn: "2026-11-23" }),
  books("PR-5109", { v: V.tarang, invoice: "TP/26-27/0981", date: "2026-11-20", taxable: 440000, rate: 5, bookedOn: "2026-11-24" }),
  books("PR-5110", { v: V.tarang, invoice: "TP/26-27/1004", date: "2026-11-21", taxable: 360000, rate: 18, po: "PO-4500-2262", bookedOn: "2026-11-25" }),
  books("PR-5111", { v: V.kaveri, invoice: "KF/TN/2627/0412", date: "2026-11-24", taxable: 96000, rate: 18, bookedOn: "2026-11-27" }),
  books("PR-5112", { v: V.ostwal, invoice: "OT/26-27/2210", date: "2026-11-18", taxable: 660000, rate: 5, po: "PO-4500-2269", bookedOn: "2026-11-21" }),
  books("PR-5113", { v: V.dhauladhar, invoice: "DWC/0388/26-27", date: "2026-11-20", taxable: 810000, rate: 18, bookedOn: "2026-11-24" }),
  books("PR-5114", { v: V.sundarban, invoice: "SJM/2026/1176", date: "2026-11-22", taxable: 720000, rate: 5, bookedOn: "2026-11-26" }),
  books("PR-5115", { v: V.vindhya, invoice: "VC/NOV/0241", date: "2026-11-24", taxable: 369000, rate: 18, bookedOn: "2026-11-27" }),
  books("PR-5116", { v: V.chinar, invoice: "CG-2627-0611", date: "2026-11-23", taxable: 180000, rate: 18, po: "PO-4500-2290", bookedOn: "2026-11-28" }),
  books("PR-5117", { v: V.mahanadi, invoice: "MMP/2627/344", date: "2026-11-26", taxable: 200000, rate: 18, po: "PO-4500-2296", bookedOn: "2026-11-30" }),
  books("PR-5118", { v: V.godavari, invoice: "GHT/26-27/0702", date: "2026-11-28", taxable: 450000, rate: 5, po: "PO-4500-2301", bookedOn: "2026-12-01" }),
  books("PR-5119", { v: V.narmada, invoice: "NP/2627/0455", date: "2026-11-21", taxable: 260000, rate: 18, po: "PO-4500-2288", bookedOn: "2026-11-26" }),
];

export const IMS: ImsRecord[] = [
  ims("IMS-7101", { v: V.saffron, invoice: "SFP/2026-27/1187", date: "2026-11-06", taxable: 1800000, rate: 18, reportedOn: "2026-11-10" }),
  // Within tolerance: rounding differences of 0.40 to 9.80 in tax.
  ims("IMS-7102", { v: V.aravali, invoice: "ALP/1123/26-27", date: "2026-11-12", taxable: 52402.22, rate: 18, taxes: t(0, 4716.2, 4716.2), reportedOn: "2026-11-20" }),
  ims("IMS-7103", { v: V.saffron, invoice: "SFP/2026-27/1203", date: "2026-11-14", taxable: 236506.67, rate: 18, taxes: t(42571.2), reportedOn: "2026-11-21" }),
  ims("IMS-7104", { v: V.neelgiri, invoice: "NC/2026/0877", date: "2026-11-13", taxable: 88055, rate: 5, taxes: t(0, 2201.37, 2201.38), reportedOn: "2026-11-20" }),
  ims("IMS-7105", { v: V.indus, invoice: "IBW-26-1442", date: "2026-11-16", taxable: 145020, rate: 18, taxes: t(26103.6), reportedOn: "2026-11-25" }),
  ims("IMS-7106", { v: V.vindhya, invoice: "VC/NOV/0219", date: "2026-11-17", taxable: 312098, rate: 5, taxes: t(15604.9), reportedOn: "2026-11-24" }),
  ims("IMS-7107", { v: V.chinar, invoice: "CG-2627-0566", date: "2026-11-18", taxable: 74835, rate: 18, taxes: t(13470.3), reportedOn: "2026-11-26" }),
  ims("IMS-7108", { v: V.mahanadi, invoice: "MMP/2627/318", date: "2026-11-19", taxable: 205345.28, rate: 18, taxes: t(36962.15), reportedOn: "2026-11-27" }),
  ims("IMS-7109", { v: V.tarang, invoice: "TP/26-27/0981", date: "2026-11-20", taxable: 440196, rate: 5, taxes: t(22009.8), reportedOn: "2026-11-28" }),
  // Billed from another state registration of the same PAN.
  ims("IMS-7110", { v: V.tarang, gstin: OTHER_GSTINS.tarangMaharashtra, invoice: "TP/26-27/1004", date: "2026-11-21", taxable: 360000, rate: 18, reportedOn: "2026-11-28" }),
  ims("IMS-7111", { v: V.kaveri, gstin: OTHER_GSTINS.kaveriTamilNadu, invoice: "KF/TN/2627/0412", date: "2026-11-24", taxable: 96000, rate: 18, reportedOn: "2026-12-02" }),
  // Goods received, invoice not booked.
  ims("IMS-7112", { v: V.neelgiri, invoice: "NC/2026/0915", date: "2026-11-25", taxable: 240000, rate: 18, reportedOn: "2026-11-30" }),
  ims("IMS-7113", { v: V.indus, invoice: "IBW-26-1498", date: "2026-11-27", taxable: 780000, rate: 18, reportedOn: "2026-12-01" }),
  ims("IMS-7114", { v: V.malabar, invoice: "MCW/1127/2026", date: "2026-11-27", taxable: 280000, rate: 5, reportedOn: "2026-12-03" }),
  // Late GSTR-1 filing on 15 Dec, after the cut-off.
  ims("IMS-7115", { v: V.ostwal, invoice: "OT/26-27/2210", date: "2026-11-18", taxable: 660000, rate: 5, reportedOn: "2026-12-15" }),
  // Same invoice uploaded twice; the first upload matches the books.
  ims("IMS-7116", { v: V.vindhya, invoice: "VC/NOV/0241", date: "2026-11-24", taxable: 369000, rate: 18, reportedOn: "2026-11-26" }),
  ims("IMS-7117", { v: V.vindhya, invoice: "VC/NOV/0241", date: "2026-11-24", taxable: 369000, rate: 18, reportedOn: "2026-12-03" }),
  // Cases for the AI agent.
  ims("IMS-7118", { v: V.chinar, invoice: "CG-2627-0611", date: "2026-11-23", taxable: 240000, rate: 18, reportedOn: "2026-11-27" }),
  ims("IMS-7119", { v: V.mahanadi, invoice: "MMP/2627/344", date: "2026-11-26", taxable: 210000, rate: 18, reportedOn: "2026-11-28" }),
  ims("IMS-7120", { v: V.satluj, invoice: "SOS/2627/1530", date: "2026-11-25", taxable: 115000, rate: 18, reportedOn: "2026-12-01" }),
  ims("IMS-7121", { v: V.narmada, invoice: "NP/2627/0455", date: "2026-11-21", taxable: 234000, rate: 18, reportedOn: "2026-11-29" }),
];

function po(id: string, v: Vendor, date: string, item: string, quantity: number, unit: string, rate: number, taxRate: number, buyer: string): PurchaseOrder {
  return {
    record_type: "purchase_order",
    record_id: id,
    supplier_name: v.name,
    supplier_gstin: v.gstin,
    po_date: date,
    item,
    quantity,
    unit,
    rate,
    tax_rate: taxRate,
    value: round2(quantity * rate),
    buyer,
  };
}

export const POS: PurchaseOrder[] = [
  po("PO-4500-2231", V.saffron, "2026-10-20", "Printed laminate rolls", 1000, "rolls", 1800, 18, P.rohan.name),
  po("PO-4500-2198", V.saffron, "2026-09-15", "Stand-up pouches", 20000, "pieces", 12, 18, P.rohan.name),
  po("PO-4500-2251", V.chinar, "2026-10-28", "Glass candle holders", 400, "pieces", 187, 18, P.shalini.name),
  po("PO-4500-2290", V.chinar, "2026-11-10", "Borosilicate glass storage jars", 200, "jars", 1200, 18, P.shalini.name),
  po("PO-4500-2262", V.tarang, "2026-11-03", "Polypropylene storage lids", 9000, "pieces", 40, 18, P.rohan.name),
  po("PO-4500-2275", V.neelgiri, "2026-11-12", "Corrugated shipping cartons", 5000, "cartons", 48, 18, P.shalini.name),
  po("PO-4500-2280", V.indus, "2026-11-14", "LED panel lights", 1200, "pieces", 650, 18, P.rohan.name),
  po("PO-4500-2284", V.malabar, "2026-11-16", "Coir doormats", 800, "pieces", 350, 5, P.shalini.name),
  po("PO-4500-2269", V.ostwal, "2026-11-04", "Cushion covers", 3000, "pieces", 220, 5, P.shalini.name),
  po("PO-4500-2296", V.mahanadi, "2026-11-05", "Pressed steel wall brackets", 500, "pieces", 400, 18, P.rohan.name),
  po("PO-4500-2179", V.mahanadi, "2026-09-02", "Steel towel rails", 1000, "pieces", 310, 18, P.rohan.name),
  po("PO-4500-2301", V.godavari, "2026-11-12", "Cotton bedsheets", 1000, "pieces", 450, 5, P.shalini.name),
  po("PO-4500-2102", V.satluj, "2026-08-11", "Ergonomic office chairs", 40, "pieces", 2150, 18, P.shalini.name),
  po("PO-4500-2288", V.narmada, "2026-11-02", "Plastic storage boxes", 500, "pieces", 520, 18, P.rohan.name),
  po("PO-4500-2209", V.narmada, "2026-09-22", "Plastic laundry baskets", 1200, "pieces", 180, 18, P.rohan.name),
];

function grn(id: string, poNumber: string, v: Vendor, on: string, received: number, accepted: number, remarks: string): GoodsReceipt {
  return {
    record_type: "goods_receipt",
    record_id: id,
    po_number: poNumber,
    supplier_gstin: v.gstin,
    received_on: on,
    location: "Manesar plant",
    received_qty: received,
    accepted_qty: accepted,
    rejected_qty: received - accepted,
    remarks,
    received_by: P.vikram.name,
  };
}

export const GRNS: GoodsReceipt[] = [
  grn("GRN-77812", "PO-4500-2231", V.saffron, "2026-11-08", 1000, 600, "Print misregistration; failed quality check"),
  grn("GRN-77640", "PO-4500-2198", V.saffron, "2026-09-28", 20000, 20000, "Received in good condition"),
  grn("GRN-77870", "PO-4500-2251", V.chinar, "2026-11-17", 400, 400, "Received in good condition"),
  grn("GRN-77968", "PO-4500-2290", V.chinar, "2026-11-27", 150, 150, "Short shipment: 150 of 200 jars received"),
  grn("GRN-77880", "PO-4500-2262", V.tarang, "2026-11-22", 9000, 9000, "Received in good condition"),
  grn("GRN-77901", "PO-4500-2275", V.neelgiri, "2026-11-26", 5000, 5000, "Received in good condition"),
  grn("GRN-77935", "PO-4500-2280", V.indus, "2026-11-28", 1200, 1200, "Received in good condition"),
  grn("GRN-77950", "PO-4500-2284", V.malabar, "2026-11-30", 800, 800, "Received in good condition"),
  grn("GRN-77862", "PO-4500-2269", V.ostwal, "2026-11-19", 3000, 3000, "Received in good condition"),
  grn("GRN-77984", "PO-4500-2296", V.mahanadi, "2026-11-25", 500, 500, "Received in good condition"),
  grn("GRN-77590", "PO-4500-2179", V.mahanadi, "2026-09-20", 1000, 1000, "Received in good condition"),
  grn("GRN-78010", "PO-4500-2301", V.godavari, "2026-12-04", 1000, 1000, "Received in good condition"),
  grn("GRN-77511", "PO-4500-2102", V.satluj, "2026-08-26", 40, 40, "Received in good condition"),
  grn("GRN-77920", "PO-4500-2288", V.narmada, "2026-11-24", 500, 500, "Received in full; quality check passed"),
  grn("GRN-77702", "PO-4500-2209", V.narmada, "2026-10-06", 1200, 1200, "Received in good condition"),
];

// GSTR-1 filing for November 2026. null = not filed in the simulated window.
export const NOV_GSTR1_FILED_ON: Record<string, string | null> = {
  ...Object.fromEntries(Object.values(V).map((v) => [v.gstin, "2026-12-10"])),
  [OTHER_GSTINS.tarangMaharashtra]: "2026-12-09",
  [OTHER_GSTINS.kaveriTamilNadu]: "2026-12-10",
  [V.ostwal.gstin]: "2026-12-15", // files late, after the cut-off
  [V.dhauladhar.gstin]: null,
  [V.sundarban.gstin]: null,
};

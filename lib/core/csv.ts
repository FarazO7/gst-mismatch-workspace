// IMS actions export. The layout is illustrative, not the GST portal's upload format. Nothing is submitted.
import { totalTax } from "./gst";
import { IMS_ACTION_LABELS } from "./labels";
import { caseRecords } from "./data";
import { casesInView, type WorkspaceState } from "./workflow";

const HEADERS = ["Case reference", "Supplier GSTIN", "Supplier name", "Invoice number", "Invoice date", "Taxable value", "Total tax", "IMS action", "Reason"].map(
  (h) => `${h} (illustrative)`,
);

const cell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function imsActionsCsv(s: WorkspaceState): string {
  const rows = casesInView(s)
    .filter((c) => c.imsAction !== "not_set")
    .map((c) => {
      const ims = caseRecords(c, s.clock.date).ims!;
      return [c.ref, ims.supplier_gstin, ims.supplier_name, ims.invoice_number, ims.invoice_date, ims.taxable_value, totalTax(ims), IMS_ACTION_LABELS[c.imsAction], c.imsReason ?? ""];
    });
  return [HEADERS, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

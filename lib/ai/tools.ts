// Read-only tool executors over the simulated data as of `asOf`. Nothing here writes, sends or decides.
import { filingStatus, grnsAsOf, threadMessages, threadsAsOf } from "@/lib/core/data";
import { formatDate } from "@/lib/core/dates";
import { formatINR } from "@/lib/core/format";
import { POS } from "@/lib/seed/records";
import type { AnyRecord, RecordRef } from "@/lib/types";
import { TOOL_ARGS, type ToolName } from "./schema";

export interface ToolRun {
  output: unknown;
  summary: string;
  returned: AnyRecord[]; // every record the model saw, in full or as a row
  opened: RecordRef[]; // records opened with a get_ tool
}

const ref = (r: AnyRecord): RecordRef => ({ record_type: r.record_type, record_id: r.record_id });
const inRange = (d: string, from: string | null, to: string | null) => (!from || d >= from) && (!to || d <= to);
const ids = (rs: AnyRecord[]) => (rs.length ? rs.map((r) => r.record_id).join(", ") : "none");
const fail = (summary: string): ToolRun => ({ output: { error: summary }, summary, returned: [], opened: [] });

export function runTool(name: string, rawArgs: unknown, asOf: string): ToolRun {
  if (!(name in TOOL_ARGS)) return fail(`Unknown tool ${name}.`);
  const parsed = TOOL_ARGS[name as ToolName].safeParse(rawArgs);
  if (!parsed.success) return fail(`Invalid arguments for ${name}.`);
  const a = parsed.data as Record<string, string | null>;

  switch (name as ToolName) {
    case "search_purchase_orders": {
      const rows = POS.filter((p) => p.supplier_gstin === a.supplier_gstin && p.po_date <= asOf && inRange(p.po_date, a.from_date, a.to_date));
      return {
        output: rows.map((p) => ({ record_type: p.record_type, record_id: p.record_id, po_date: p.po_date, item: p.item, value: p.value })),
        summary: `Found ${rows.length} purchase order${rows.length === 1 ? "" : "s"}: ${ids(rows)}.`,
        returned: rows,
        opened: [],
      };
    }
    case "get_purchase_order": {
      const po = POS.find((p) => p.record_id === a.po_number && p.po_date <= asOf);
      if (!po) return fail(`No purchase order ${a.po_number}.`);
      return { output: po, summary: `Opened ${po.record_id}: ${po.quantity} ${po.unit} of ${po.item.toLowerCase()} at ${formatINR(po.rate)}, buyer ${po.buyer}.`, returned: [po], opened: [ref(po)] };
    }
    case "search_goods_receipts": {
      const rows = grnsAsOf(asOf).filter((g) => g.supplier_gstin === a.supplier_gstin && inRange(g.received_on, a.from_date, a.to_date));
      return {
        output: rows.map((g) => ({ record_type: g.record_type, record_id: g.record_id, po_number: g.po_number, received_on: g.received_on })),
        summary: `Found ${rows.length} goods receipt${rows.length === 1 ? "" : "s"}: ${ids(rows)}.`,
        returned: rows,
        opened: [],
      };
    }
    case "get_goods_receipts": {
      const rows = grnsAsOf(asOf).filter((g) => g.po_number === a.po_number);
      if (!rows.length) return fail(`No goods receipts against ${a.po_number}.`);
      const s = rows.map((g) => `${g.record_id} (${g.received_qty} received, ${g.accepted_qty} accepted, ${g.rejected_qty} rejected)`).join("; ");
      return { output: rows, summary: `Opened goods receipts against ${a.po_number}: ${s}.`, returned: rows, opened: rows.map(ref) };
    }
    case "get_supplier_filing_status": {
      const fs = filingStatus(a.supplier_gstin!, a.period!, asOf);
      if (!fs) return fail(`No filing record for ${a.supplier_gstin}.`);
      return {
        output: fs,
        summary: `GSTR-1 for ${a.period} is "${fs.status}"${fs.filed_on ? `, filed on ${formatDate(fs.filed_on)}` : ""}.`,
        returned: [fs],
        opened: [ref(fs)],
      };
    }
    case "search_email_threads": {
      if (!a.po_number && !a.invoice_number && !a.supplier_gstin) return fail("Give at least one of po_number, invoice_number or supplier_gstin.");
      const rows = threadsAsOf(asOf).filter(
        (t) =>
          (!a.po_number || t.po_number === a.po_number) &&
          (!a.invoice_number || t.invoice_number === a.invoice_number) &&
          (!a.supplier_gstin || t.supplier_gstin === a.supplier_gstin),
      );
      return {
        output: rows.map((t) => ({ ...t, last_message_at: threadMessages(t.record_id, asOf).at(-1)?.sent_at })),
        summary: `Found ${rows.length} email thread${rows.length === 1 ? "" : "s"}: ${ids(rows)}.`,
        returned: rows,
        opened: [],
      };
    }
    case "get_email_thread": {
      const thread = threadsAsOf(asOf).find((t) => t.record_id === a.thread_id);
      if (!thread) return fail(`No email thread ${a.thread_id}.`);
      const messages = threadMessages(thread.record_id, asOf);
      return {
        output: { ...thread, messages },
        summary: `Opened ${thread.record_id} "${thread.subject}" with ${messages.length} message${messages.length === 1 ? "" : "s"}: ${ids(messages)}.`,
        returned: [thread, ...messages],
        opened: [ref(thread)],
      };
    }
  }
}

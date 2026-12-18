// Tool argument and submit_findings schemas. zod validates; the same schemas become strict JSON schemas for the model.
import { z } from "zod";
import { CAUSE_CATEGORIES } from "@/lib/types";

const RECORD_TYPES = ["books_record", "ims_record", "purchase_order", "goods_receipt", "filing_status", "email_thread", "email_message"] as const;
const reason = z.string().describe("Why you are making this call, in one sentence.");
const date = z.string().nullable().describe("YYYY-MM-DD, or null");

export const TOOL_ARGS = {
  search_purchase_orders: z.object({ supplier_gstin: z.string(), from_date: date, to_date: date, reason }),
  get_purchase_order: z.object({ po_number: z.string(), reason }),
  search_goods_receipts: z.object({ supplier_gstin: z.string(), from_date: date, to_date: date, reason }),
  get_goods_receipts: z.object({ po_number: z.string(), reason }),
  get_supplier_filing_status: z.object({ supplier_gstin: z.string(), period: z.string().describe("YYYY-MM"), reason }),
  search_email_threads: z.object({ po_number: z.string().nullable(), invoice_number: z.string().nullable(), supplier_gstin: z.string().nullable(), reason }),
  get_email_thread: z.object({ thread_id: z.string(), reason }),
} as const;
export type ToolName = keyof typeof TOOL_ARGS;

const recordRef = { record_type: z.enum(RECORD_TYPES), record_id: z.string() };

export const FindingsSchema = z.object({
  outcome: z.enum(["cause_found", "insufficient_evidence", "conflicting_evidence"]),
  cause_category: z.enum(CAUSE_CATEGORIES).nullable(),
  cause_summary: z.string().max(160).nullable(),
  evidence: z.array(
    z.object({
      ...recordRef,
      fact: z.string().max(200),
      stance: z.enum(["supports", "contradicts", "neutral"]),
      quote: z.string().max(300).nullable().describe("Required for email_message: an exact quote from the message body."),
    }),
  ),
  owner: z
    .object({
      name: z.string(),
      team: z.enum(["supplier", "accounts_payable", "warehouse", "procurement"]),
      email: z.string(),
      identified_by: z.object({ ...recordRef, field: z.string() }),
    })
    .nullable(),
  draft_follow_up: z.object({ subject: z.string(), body: z.string() }).nullable(),
});
export type Findings = z.infer<typeof FindingsSchema>;

/** OpenAI strict mode: every property required, no extra properties. Nullable fields stay nullable. */
export function strictJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { target: "draft-7", io: "input" }) as Record<string, unknown>;
  delete json.$schema;
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const n = node as Record<string, unknown>;
    if (n.type === "object" && n.properties) {
      n.additionalProperties = false;
      n.required = Object.keys(n.properties as object);
    }
    Object.values(n).forEach((v) => (Array.isArray(v) ? v.forEach(walk) : walk(v)));
  };
  walk(json);
  return json;
}

const DESCRIPTIONS: Record<ToolName | "submit_findings", string> = {
  search_purchase_orders: "List purchase orders for a supplier GSTIN, optionally by PO date. Returns summary rows.",
  get_purchase_order: "Open one purchase order by PO number. Returns the full record.",
  search_goods_receipts: "List goods receipts for a supplier GSTIN, optionally by receipt date. Returns summary rows.",
  get_goods_receipts: "Open all goods receipts recorded against a PO number. Returns the full records.",
  get_supplier_filing_status: "Get a supplier GSTIN's GSTR-1 filing status for a period (YYYY-MM).",
  search_email_threads: "Find email threads by PO number, invoice number or supplier GSTIN (all given values must match). Returns summary rows.",
  get_email_thread: "Open one email thread with all its messages.",
  submit_findings: "Submit your findings. Call this exactly once, at the end.",
};

export const TOOL_DEFINITIONS = [
  ...(Object.keys(TOOL_ARGS) as ToolName[]).map((name) => ({
    type: "function" as const,
    name,
    description: DESCRIPTIONS[name],
    strict: true,
    parameters: strictJsonSchema(TOOL_ARGS[name]),
  })),
  { type: "function" as const, name: "submit_findings", description: DESCRIPTIONS.submit_findings, strict: true, parameters: strictJsonSchema(FindingsSchema) },
];

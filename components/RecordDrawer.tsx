"use client";
// Clicking any record ID opens it in a side panel, as it stands on the simulated date.
import * as Dialog from "@radix-ui/react-dialog";
import { createContext, useContext, useState, type ReactNode } from "react";
import { findRecord, threadMessages } from "@/lib/core/data";
import { formatDate } from "@/lib/core/dates";
import { formatINR } from "@/lib/core/format";
import { useStore } from "@/lib/state/store";
import type { RecordRef } from "@/lib/types";
import { KeyValue } from "./ui";

const TYPE_LABELS: Record<RecordRef["record_type"], string> = {
  books_record: "Books record",
  ims_record: "IMS record",
  purchase_order: "Purchase order",
  goods_receipt: "Goods receipt",
  filing_status: "GSTR-1 filing status",
  email_thread: "Email thread",
  email_message: "Email message",
  vendor: "Vendor master",
  person: "Owners directory",
};

const MONEY = new Set(["taxable_value", "igst", "cgst", "sgst", "rate", "value"]);
const DATES = /(_date|_on)$/;

function show(k: string, v: unknown): ReactNode {
  if (v === null || v === undefined || v === "") return <span className="text-muted">None</span>;
  if (typeof v === "number" && MONEY.has(k)) return <span className="num">{formatINR(v)}</span>;
  if (typeof v === "number") return <span className="num">{v.toLocaleString("en-IN")}{k === "tax_rate" ? "%" : ""}</span>;
  if (typeof v === "string" && DATES.test(k) && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatDate(v);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v)) return `${formatDate(v.slice(0, 10))} ${v.slice(11)}`;
  return String(v);
}

const label = (k: string) => (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, " ").replace(/\bpo\b/i, "PO").replace(/\bgstin\b/i, "GSTIN");

const Ctx = createContext<(r: RecordRef) => void>(() => {});

export function RecordDrawerProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<RecordRef | null>(null);
  const { state } = useStore();
  const record = open && findRecord(open.record_type, open.record_id, state.clock.date);
  const messages = open?.record_type === "email_thread" ? threadMessages(open.record_id, state.clock.date) : [];

  return (
    <Ctx.Provider value={setOpen}>
      {children}
      <Dialog.Root open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-ink/20" />
          <Dialog.Content className="fixed inset-y-0 right-0 w-full max-w-lg overflow-y-auto border-l border-line bg-surface p-5 shadow-lg" aria-describedby={undefined}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted">{open && TYPE_LABELS[open.record_type]}</p>
                <Dialog.Title className="text-base font-semibold">{open?.record_id}</Dialog.Title>
                <p className="text-xs text-muted">Simulated data as of {formatDate(state.clock.date)}</p>
              </div>
              <Dialog.Close className="rounded-md border border-line px-2 py-1 text-sm hover:bg-subtle">Close</Dialog.Close>
            </div>
            {!record ? (
              <p className="text-sm text-muted">This record does not exist on the simulated date.</p>
            ) : (
              <KeyValue rows={Object.entries(record).filter(([k]) => k !== "record_type" && k !== "record_id" && k !== "body").map(([k, v]) => [label(k), show(k, v)])} />
            )}
            {record?.record_type === "email_message" && <pre className="mt-4 whitespace-pre-wrap rounded-md bg-subtle p-3 font-sans text-sm">{record.body}</pre>}
            {messages.map((m) => (
              <article key={m.record_id} className="mt-4 rounded-md border border-line p-3 text-sm">
                <p className="font-medium">
                  {m.from_name} <span className="font-normal text-muted">&lt;{m.from_email}&gt;</span>
                </p>
                <p className="text-xs text-muted">
                  {m.record_id} · {formatDate(m.sent_at.slice(0, 10))} {m.sent_at.slice(11)}
                </p>
                <pre className="mt-2 whitespace-pre-wrap font-sans">{m.body}</pre>
              </article>
            ))}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </Ctx.Provider>
  );
}

export function RecordLink({ r, children }: { r: RecordRef; children?: ReactNode }) {
  const open = useContext(Ctx);
  return (
    <button type="button" onClick={() => open(r)} className="font-mono text-[13px] text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
      {children ?? r.record_id}
    </button>
  );
}

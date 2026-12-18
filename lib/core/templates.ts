// Standard follow-up texts. Every subject carries the case reference.
import { CONFIG, PERIODS, type PeriodId } from "@/lib/config";
import { COMPANY } from "@/lib/seed/master";
import type { CauseCategory, RuleId, Team } from "@/lib/types";
import { formatDate } from "./dates";
import { formatINR } from "./format";
import { CAUSE_LABELS } from "./labels";

export interface Message {
  subject: string;
  body: string;
}

interface Ctx {
  ref: string;
  period: PeriodId;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  taxable: number;
  ownerName: string;
  ownerTeam: Team;
}

const firstName = (name: string) => name.split(" ")[0];

export function wrap(ctx: Ctx, text: string): string {
  if (ctx.ownerTeam === "supplier") {
    return `Dear ${ctx.ownerName},\n\n${text}\n\nPlease keep ${ctx.ref} in the subject when you reply.\n\nRegards,\n${CONFIG.user.name}\n${CONFIG.user.role}, ${COMPANY.name}`;
  }
  return `Hi ${firstName(ctx.ownerName)},\n\n${text}\n\nPlease reply with ${ctx.ref} in the subject.\n\nThanks,\n${firstName(CONFIG.user.name)}`;
}

const head = (ctx: Ctx) => `${ctx.ref} · ${ctx.supplierName} · ${ctx.invoiceNumber}`;

export function ruleMessage(ruleId: RuleId, ctx: Ctx, extra: { otherGstin?: string; reportedGstin?: string; po?: string; grn?: string; grnDate?: string; dates?: string }): Message {
  const inv = `invoice ${ctx.invoiceNumber} dated ${formatDate(ctx.invoiceDate)}`;
  const label = PERIODS[ctx.period].label.replace(" 2026", "");
  switch (ruleId) {
    case "gstin_differs":
      return {
        subject: `${ctx.ref}: ${ctx.invoiceNumber} reported under a different GSTIN`,
        body: wrap(
          ctx,
          `You reported ${inv} under GSTIN ${extra.reportedGstin}. Our vendor master and purchase records hold your GSTIN ${extra.otherGstin}, and we booked the invoice under it. Please confirm which registration billed this supply and, if it was billed from the wrong one, amend it through GSTR-1A.`,
        ),
      };
    case "grn_not_booked":
      return {
        subject: `${ctx.ref}: please book ${ctx.invoiceNumber}`,
        body: wrap(
          ctx,
          `${ctx.supplierName} reported ${inv} (taxable ${formatINR(ctx.taxable)}) in IMS. Goods were received against ${extra.po} on ${extra.grnDate} (${extra.grn}), but the invoice is not in the purchase register. Please book it, or tell me why it is on hold.`,
        ),
      };
    case "gstr1_not_filed":
      return {
        subject: `${ctx.ref}: ${ctx.invoiceNumber} not in your ${label} GSTR-1`,
        body: wrap(
          ctx,
          `Our books hold ${inv} for a taxable value of ${formatINR(ctx.taxable)}. Your GSTR-1 for ${PERIODS[ctx.period].label} is not filed yet, so the invoice is not in our GSTR-2B and we cannot claim the input tax credit. Please file GSTR-1 with this invoice and confirm the date.`,
        ),
      };
    case "duplicate_upload":
      return {
        subject: `${ctx.ref}: ${ctx.invoiceNumber} uploaded twice`,
        body: wrap(
          ctx,
          `${inv[0].toUpperCase()}${inv.slice(1)} appears twice in IMS under your GSTIN (reported on ${extra.dates}). We received and booked it once. Please confirm the duplicate and remove it through GSTR-1A.`,
        ),
      };
  }
}

const ASKS: Record<CauseCategory, string> = {
  partial_acceptance_quality_rejection: "Please confirm whether the rejected quantity will be replaced, returned or covered by a credit note.",
  partial_delivery_replacement_pending: "Please confirm when the balance will be delivered.",
  rate_revised_after_po: "Please check the booked value against the revised rate and correct the booking if needed.",
  supplier_reporting_later_period: "Please confirm the period in which this invoice will be reported in GSTR-1.",
  invoice_not_ours: "We have no order or goods receipt for this invoice. Please confirm whether it was reported against our GSTIN by mistake and amend it.",
  other: "Please review it and tell me what is needed to resolve it.",
};

export function standardMessage(category: CauseCategory, ctx: Ctx): Message {
  return {
    subject: `${ctx.ref}: ${CAUSE_LABELS[category].toLowerCase()} (${ctx.invoiceNumber})`,
    body: wrap(
      ctx,
      `We are resolving a GST mismatch on invoice ${ctx.invoiceNumber} from ${ctx.supplierName}. The likely cause: ${CAUSE_LABELS[category].toLowerCase()}. ${ASKS[category]}`,
    ),
  };
}

export function reminderMessage(ctx: Ctx, lastSentOn: string): Message {
  return {
    subject: `Reminder: ${head(ctx)}`,
    body: wrap(
      ctx,
      `Following up on my message of ${formatDate(lastSentOn)} about ${ctx.ref}. Please reply with an update. GSTR-3B for ${PERIODS[ctx.period].label} is due on ${formatDate(PERIODS[ctx.period].gstr3bDue)}.`,
    ),
  };
}

export const replySubject = (ref: string, supplierName: string, invoiceNumber: string) => `Re: ${ref} · ${supplierName} · ${invoiceNumber}`;

/** Case references found in an email subject. Replies attach to cases this way. */
export const refsInSubject = (subject: string) => subject.match(/GST-[A-Z]{3}\d{2}-\d{3}/g) ?? [];

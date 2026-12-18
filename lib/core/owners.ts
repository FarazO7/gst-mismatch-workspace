// Default owner for a team, from the vendor master and the owners directory.
import { POS } from "@/lib/seed/records";
import { P, PEOPLE } from "@/lib/seed/master";
import type { RecordRef, Team } from "@/lib/types";
import { vendorFor } from "./data";

export interface Owner {
  name: string;
  email: string;
  team: Team;
  identifiedBy?: RecordRef & { field: string };
  source: "mapping" | "ai" | "user";
}

export function defaultOwner(team: Team, ctx: { gstin: string; poNumber?: string | null }): Owner {
  if (team === "supplier") {
    const v = vendorFor(ctx.gstin);
    if (v) return { name: v.contact_name, email: v.contact_email, team, source: "mapping", identifiedBy: { record_type: "vendor", record_id: v.record_id, field: "contact_name" } };
  }
  if (team === "procurement" && ctx.poNumber) {
    const po = POS.find((p) => p.record_id === ctx.poNumber);
    const buyer = po && PEOPLE.find((p) => p.name === po.buyer);
    if (po && buyer) return { name: buyer.name, email: buyer.email, team, source: "mapping", identifiedBy: { record_type: "purchase_order", record_id: po.record_id, field: "buyer" } };
  }
  const p = team === "accounts_payable" ? P.neha : team === "warehouse" ? P.vikram : P.rohan;
  return { name: p.name, email: p.email, team: team === "supplier" ? "procurement" : team, source: "mapping", identifiedBy: { record_type: "person", record_id: p.record_id, field: "name" } };
}

export const TEAM_LABELS: Record<Team, string> = {
  supplier: "Supplier",
  accounts_payable: "Accounts payable",
  warehouse: "Warehouse",
  procurement: "Procurement",
};

/** Everyone a case can be reassigned to: internal owners plus the supplier contact. */
export function ownerChoices(gstin: string): Owner[] {
  const internal = PEOPLE.filter((p) => p.team !== "tax").map<Owner>((p) => ({
    name: p.name,
    email: p.email,
    team: p.team as Team,
    source: "user",
    identifiedBy: { record_type: "person", record_id: p.record_id, field: "name" },
  }));
  const v = vendorFor(gstin);
  return v
    ? [{ name: v.contact_name, email: v.contact_email, team: "supplier", source: "user", identifiedBy: { record_type: "vendor", record_id: v.record_id, field: "contact_name" } }, ...internal]
    : internal;
}

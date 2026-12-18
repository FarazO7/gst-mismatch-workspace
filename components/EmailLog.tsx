"use client";
import Link from "next/link";
import { formatDate } from "@/lib/core/dates";
import type { MailItem } from "@/lib/core/workflow";
import { useStore } from "@/lib/state/store";
import { Badge, Empty } from "./ui";

const KIND: Record<MailItem["kind"], string> = { digest: "Daily digest", supplier_email: "Supplier email", reply: "Reply" };

export function EmailLog() {
  const { state } = useStore();
  const mail = [...state.mail].reverse();
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Email (simulated)</h1>
      <p className="text-sm text-muted">A read-only log of messages the workspace sent and replies it received. No real email is sent.</p>
      {mail.length === 0 ? (
        <Empty>No messages yet. Internal digests go out at 10:00 when you advance the day; supplier emails go out when you approve them.</Empty>
      ) : (
        <ul className="space-y-2">
          {mail.map((m) => (
            <li key={m.id} className="rounded-lg border border-line bg-surface">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
                  <span className="w-36 shrink-0 text-xs text-muted">
                    {formatDate(m.at.date)} {m.at.time}
                  </span>
                  <Badge tone={m.kind === "reply" ? "blue" : "neutral"}>{KIND[m.kind]}</Badge>
                  <span className="font-medium">{m.subject}</span>
                  <span className="text-muted">
                    {m.from.name} to {m.to.name}
                  </span>
                </summary>
                <div className="border-t border-line px-4 py-3 text-sm">
                  <p className="text-xs text-muted">
                    From {m.from.name} &lt;{m.from.email}&gt; · To {m.to.name} &lt;{m.to.email}&gt;
                  </p>
                  <p className="my-1 flex flex-wrap gap-2 text-xs">
                    Cases:
                    {m.caseRefs.map((r) => (
                      <Link key={r} href={`/cases/${r}`} className="text-accent hover:underline">{r}</Link>
                    ))}
                  </p>
                  <pre className="mt-2 whitespace-pre-wrap font-sans">{m.body}</pre>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";
// Small shared building blocks. Colour only carries meaning: amber due soon, red overdue, green resolved.
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { formatINR, formatSignedINR } from "@/lib/core/format";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-white border-accent hover:bg-accent-hover",
  secondary: "bg-surface text-ink border-line hover:bg-subtle",
  ghost: "bg-transparent text-accent border-transparent hover:bg-accent-soft",
  danger: "bg-surface text-red border-line hover:bg-red-soft",
};

export function Button({ variant = "secondary", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...p}
      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  );
}

type Tone = "neutral" | "blue" | "amber" | "red" | "green";
const TONES: Record<Tone, string> = {
  neutral: "bg-subtle text-ink border-line",
  blue: "bg-accent-soft text-accent border-accent/20",
  amber: "bg-amber-soft text-amber border-amber/20",
  red: "bg-red-soft text-red border-red/20",
  green: "bg-green-soft text-green border-green/20",
};

export function Badge({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Panel({ title, actions, children, className = "" }: { title: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-line bg-surface ${className}`}>
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {actions}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function AiLabel({ model }: { model: string }) {
  return <Badge tone="blue">AI agent{model ? ` · ${model}` : ""}</Badge>;
}

export const Inr = ({ v, signed = false }: { v: number; signed?: boolean }) => <span className="num">{signed ? formatSignedINR(v) : formatINR(v)}</span>;

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass = "w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm";

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

export function KeyValue({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-1.5 text-sm">
      {rows.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

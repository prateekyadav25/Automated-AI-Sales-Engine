"use client";

import { Go, Line } from "@/components/ds";
import { Badge } from "@/components/ui";
import {
  evidenceLabel,
  evidenceTone,
  statusLabel,
  statusTone,
  type Outcome,
  type StepDef,
  type StepStatus,
} from "@/lib/live-demo";
import type { ReactNode } from "react";

export function Spinner() {
  return (
    <span
      aria-hidden
      className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--brand)]"
    />
  );
}

export function StatusBadge({ status }: { status: StepStatus }) {
  return (
    <span className="inline-flex items-center gap-2">
      {status === "running" ? <Spinner /> : null}
      <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>
    </span>
  );
}

export function StepList<K extends string>({
  steps,
  outcomes,
  selected,
  onSelect,
}: {
  steps: StepDef<K>[];
  outcomes: Partial<Record<K, Outcome>>;
  selected: K;
  onSelect: (key: K) => void;
}) {
  return (
    <ol className="space-y-2" aria-label="Workflow steps">
      {steps.map((step, index) => {
        const status = outcomes[step.key]?.status ?? "waiting";
        const active = step.key === selected;
        return (
          <li key={step.key}>
            <button
              type="button"
              onClick={() => onSelect(step.key)}
              aria-current={active ? "step" : undefined}
              className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors duration-300 ${
                active ? "border-[var(--brand)] bg-[var(--brand-bg)]" : "border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--raised)]"
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="num w-5 shrink-0 text-sm text-[var(--faint)]">{index + 1}</span>
                <span className="truncate text-sm text-[var(--ink)]">{step.title}</span>
              </span>
              <StatusBadge status={status} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function ResultPanel({
  step,
  outcome,
  children,
}: {
  step: StepDef<string>;
  outcome: Outcome | undefined;
  children?: ReactNode;
}) {
  const status = outcome?.status ?? "waiting";
  return (
    <section className="panel transition-opacity duration-300" aria-live="polite">
      <header className="panel-head">
        <h2>{step.title}</h2>
        <StatusBadge status={status} />
      </header>
      <div className="panel-body space-y-4">
        <div>
          <Line label="Action" value={step.action} />
          <Line label="Service or provider" value={outcome?.service || "Not started"} />
          <Line label="Status" value={statusLabel(status)} />
          <Line label="Result" value={<span className="whitespace-pre-line text-right">{outcome?.result || "Not run yet."}</span>} />
          <Line label="Saved record" value={outcome?.saved || "Nothing saved yet."} />
          <Line
            label="Evidence"
            value={outcome ? <Badge tone={evidenceTone(outcome.evidence)}>{evidenceLabel(outcome.evidence)}</Badge> : "—"}
          />
        </div>
        {children}
        {outcome && outcome.links.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {outcome.links.map((link) => (
              <Go key={`${link.href}-${link.label}`} href={link.href}>
                {link.label}
              </Go>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--input)] p-3">
      <p className="text-xs uppercase tracking-wide text-[var(--faint)]">{label}</p>
      <div className="mt-1 text-sm text-[var(--ink)]">{children}</div>
    </div>
  );
}

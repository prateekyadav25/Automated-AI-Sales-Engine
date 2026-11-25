import { Icon } from "@/components/icon";
import type { ReactNode } from "react";

export function LoadingState({ label = "Loading" }: { label?: string }) {
  return (
    <div className="panel p-8" role="status" aria-live="polite">
      <div className="h-3 w-40 animate-pulse rounded bg-raised" aria-hidden="true" />
      <div className="mt-4 h-24 animate-pulse rounded-lg bg-raised" aria-hidden="true" />
      <div className="mt-3 h-3 w-28 animate-pulse rounded bg-raised" aria-hidden="true" />
      <p className="mt-4 text-sm text-[var(--muted)]">{label}…</p>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel empty" role="region" aria-label={title}>
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-[#101722] text-[var(--muted)]">
        <Icon name="file" />
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--blocked-bg)] p-4 text-sm text-[var(--rose)]" role="alert" aria-live="assertive">
      <p className="flex items-center gap-2 font-semibold">
        <Icon name="alert" />
        <span>This could not be completed</span>
      </p>
      <p className="mt-1 text-[var(--muted)]">{message} Retry after the cause is clear. A provider timeout is reconciled before it is repeated.</p>
    </div>
  );
}

export function DeniedState() {
  return <ErrorState message="You do not have permission to view this page." />;
}

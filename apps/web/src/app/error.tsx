"use client";

import { Button } from "@/components/ui";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg items-center justify-center px-6">
      <div className="panel w-full p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Desk error</p>
        <h1 className="mt-3 text-2xl font-semibold text-navy">This screen could not be rendered</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          {error.message || "An unexpected error stopped this page."}
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-xs text-[var(--meta)]">Reference: {error.digest}</p>
        ) : null}
        <Button className="mt-6" onClick={() => reset()}>
          Try again
        </Button>
      </div>
    </div>
  );
}

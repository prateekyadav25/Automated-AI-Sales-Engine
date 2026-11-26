"use client";

import { Notice } from "@/components/ds";
import { SalesWorkflow } from "@/components/live-demo/sales-workflow";
import { SocialWorkflow } from "@/components/live-demo/social-workflow";
import { PageHeader } from "@/components/page-header";
import { DeniedState, EmptyState, ErrorState, LoadingState } from "@/components/states";
import { useAuth } from "@/lib/auth";
import { live, type SalesContext } from "@/lib/live-demo";
import { ApiError } from "@agrayian/sdk";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

type Mode = "sales" | "social";

function WorkflowButton({
  title,
  body,
  active,
  disabled,
  note,
  onClick,
}: {
  title: string;
  body: string;
  active: boolean;
  disabled: boolean;
  note: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`panel w-full p-6 text-left transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-60 ${
        active ? "border-[var(--brand)] bg-[var(--brand-bg)]" : "hover:bg-[var(--raised)]"
      }`}
    >
      <span className="block text-xl font-semibold text-[var(--ink)]">{title}</span>
      <span className="mt-2 block text-sm text-[var(--dim)]">{body}</span>
      {note ? <span className="mt-3 block text-xs text-[var(--amber)]">{note}</span> : null}
    </button>
  );
}

export default function JuryLivePage() {
  const { can, loading } = useAuth();
  const [mode, setMode] = useState<Mode | null>(null);
  const [salesRun, setSalesRun] = useState(0);
  const [socialRun, setSocialRun] = useState(0);
  const canSales = can("leads.read");
  const canSocial = can("social_growth.read");
  const probe = useQuery({
    queryKey: ["live-demo-context"],
    queryFn: () => live<SalesContext>("/sales/context"),
    enabled: !loading && canSales,
    retry: false,
  });

  if (loading) return <LoadingState label="Checking your access" />;
  if (!canSales && !canSocial) return <DeniedState />;

  function start(next: Mode) {
    setMode(next);
    if (next === "sales") setSalesRun((value) => value + 1);
    else setSocialRun((value) => value + 1);
  }

  const disabledPage = probe.error instanceof ApiError && probe.error.status === 404;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Live demo"
        title="Revenue OS — AI Live Demo"
        subtitle="Press a button. The backend runs the real services. Rules or the configured model process the task, and the result is shown with its evidence."
      />
      <Notice
        title="Every result comes from this copy's API"
        body="Each step is labeled live, local, deterministic, labeled mock or fixture. Nothing is sent, booked, published, dialed or spent without your approval, and publishing and ad spend stay off."
      />
      {probe.isLoading && canSales ? <LoadingState label="Loading the product, plan and ICP" /> : null}
      {disabledPage ? <ErrorState message="The guided live page is turned off in this deployment. It runs only in the isolated showcase copy." /> : null}
      {probe.isError && !disabledPage ? <ErrorState message={probe.error instanceof Error ? probe.error.message : "The sales context could not be loaded."} /> : null}
      {!disabledPage ? (
        <div className="grid gap-4 md:grid-cols-2">
          <WorkflowButton
            title="Find & Convert Leads"
            body="Discovery, rules-v1 scoring, research, a Gmail test you approve, reply processing, a browser voice test, and the quotation and onboarding records."
            active={mode === "sales"}
            disabled={!canSales || probe.isLoading}
            note={canSales ? (probe.data?.blocker ? probe.data.blocker : "") : "Your role cannot read leads."}
            onClick={() => start("sales")}
          />
          <WorkflowButton
            title="Automate Social Media"
            body="Brand facts and their approval, the content strategy, the 30-day calendar, a Pillow-rendered post, scheduling, the publish gate and the draft Meta campaign."
            active={mode === "social"}
            disabled={!canSocial}
            note={canSocial ? "" : "Your role cannot read social growth."}
            onClick={() => start("social")}
          />
        </div>
      ) : null}
      {mode === null && !disabledPage && !probe.isLoading ? (
        <EmptyState title="Choose a workflow" body="Each step appears in a list with its status. Select any step to see what it did, which service ran, the saved record and its evidence label." />
      ) : null}
      <div className={mode === "sales" ? "" : "hidden"}>{canSales && salesRun > 0 ? <SalesWorkflow run={salesRun} /> : null}</div>
      <div className={mode === "social" ? "" : "hidden"}>{canSocial && socialRun > 0 ? <SocialWorkflow run={socialRun} /> : null}</div>
    </div>
  );
}

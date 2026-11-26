"use client";

import { AssetPreview, CheckList, ProvenanceTag, StatusTag } from "@/components/growth-ui";
import { Badge, Button } from "@/components/ui";
import { when } from "@/lib/format";
import {
  growth,
  send,
  type AttributionView,
  type BrandView,
  type CalendarItem,
  type Creative,
  type GrowthAccount,
  type Overview,
  type StrategyView,
} from "@/lib/growth";
import { call, continues, errorOutcome, waiting, type Campaign, type Outcome, type StepDef } from "@/lib/live-demo";
import { useCallback, useEffect, useRef, useState } from "react";
import { Fact, ResultPanel, StepList } from "./steps";

type SocialKey = "brand" | "facts" | "strategy" | "calendar" | "creative" | "schedule" | "publish" | "campaign";

const STEPS: StepDef<SocialKey>[] = [
  { key: "brand", title: "Brand analysis", action: "Read the company website for brand facts, or show the stored facts when website reading is off." },
  { key: "facts", title: "Fact approval", action: "Approve or reject each brand fact. Content may only use approved facts." },
  { key: "strategy", title: "Content strategy", action: "Show the audience, pillars, posting frequency and accounts, and its approval." },
  { key: "calendar", title: "30-day calendar", action: "Show the rolling plan of posts for the next 30 days." },
  { key: "creative", title: "Next image post", action: "Render the next planned image post with Pillow, plus the existing carousel and Reel." },
  { key: "schedule", title: "Approve and schedule", action: "Approve the creative and schedule it to its destination account." },
  { key: "publish", title: "Publishing gate", action: "Run the real publish gate. Publishing stays disabled; nothing reaches Meta." },
  { key: "campaign", title: "Meta campaign proposal", action: "Show the draft paid campaign and the CRM lead that came from social. No activation or spend." },
];

const SERVICE: Record<SocialKey, string> = {
  brand: "Brand analysis service",
  facts: "Brand fact review",
  strategy: "Content strategy",
  calendar: "Calendar planner",
  creative: "Creative service (Pillow renderer)",
  schedule: "Creative review and scheduler",
  publish: "Publisher gate",
  campaign: "Campaign records",
};

type CalendarView = { start: string; end: string; items: CalendarItem[]; by_status: Record<string, number> };
type ScheduleResult = { status: string; authorization: string; detail: string; approval_id: string; planned_for: string };
type PublishResult = { status: string; detail: string; published: boolean };
type AnalyzeResult = { status: string; detail: string; brand?: BrandView };

type SocialData = {
  brand?: BrandView;
  analyze?: AnalyzeResult;
  strategy?: StrategyView;
  accounts?: GrowthAccount[];
  calendar?: CalendarView;
  creative?: Creative;
  showcase?: Creative[];
  schedule?: ScheduleResult;
  publish?: PublishResult;
  overview?: Overview;
  campaign?: Campaign | null;
  attribution?: AttributionView;
};

function upcoming(items: CalendarItem[]): CalendarItem[] {
  const now = Date.now();
  return items.filter((item) => Date.parse(item.planned_for) > now).sort((a, b) => Date.parse(a.planned_for) - Date.parse(b.planned_for));
}

function counts(values: Record<string, number>): string {
  return Object.entries(values)
    .map(([key, count]) => `${count} ${key.replaceAll("_", " ")}`)
    .join(", ");
}

function CreativeCard({ creative }: { creative: Creative }) {
  return (
    <Fact label={`${creative.format} · v${creative.version} · ${creative.status} · caption by ${creative.generation}`}>
      <div className="flex flex-wrap gap-3">
        {creative.assets.slice(0, 3).map((asset) => (
          <AssetPreview key={asset.id} asset={asset} />
        ))}
      </div>
      <p className="mt-2 whitespace-pre-line">{creative.caption}</p>
      <p className="mt-1 text-[var(--blue)]">{creative.hashtags.map((tag) => `#${tag}`).join(" ")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <StatusTag status={creative.quality_state} />
        {creative.account ? <ProvenanceTag value={creative.account.provenance} /> : null}
        {creative.claims.unsupported?.length ? <Badge tone="rose">Unsupported: {creative.claims.unsupported.join(", ")}</Badge> : null}
      </div>
      <CheckList checks={creative.quality.caption?.checks} />
    </Fact>
  );
}

export function SocialWorkflow({ run }: { run: number }) {
  const [outcomes, setOutcomes] = useState<Partial<Record<SocialKey, Outcome>>>({});
  const [selected, setSelected] = useState<SocialKey>("brand");
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<SocialData>({});
  const ref = useRef<SocialData>({});
  const busyRef = useRef(false);

  const patch = useCallback((next: Partial<SocialData>) => {
    ref.current = { ...ref.current, ...next };
    setData(ref.current);
  }, []);

  const setOutcome = useCallback((key: SocialKey, outcome: Outcome) => {
    setOutcomes((prev) => ({ ...prev, [key]: outcome }));
  }, []);

  async function runBrand(): Promise<Outcome> {
    const brand = await growth<BrandView>("/brand");
    const analyze = await growth<AnalyzeResult>("/brand/analyze", send({ website_url: brand.profile?.website_url ?? "" }));
    const view = analyze.brand ?? brand;
    patch({ brand: view, analyze });
    const links = [{ label: "Open brand", href: "/growth/brand" }];
    if (analyze.status === "blocked" || analyze.status === "failed") {
      const operator = view.facts.filter((fact) => fact.method === "operator").length;
      return {
        status: "simulated",
        service: SERVICE.brand,
        evidence: "fixture",
        result: `Website reading did not run: ${analyze.detail}\nShowing ${view.facts.length} stored facts (${operator} recorded by the operator) for the fictional Northstar brand. These are sample facts.`,
        saved: "Nothing new was saved.",
        links,
      };
    }
    return {
      status: "completed",
      service: `${SERVICE.brand} reading ${view.profile?.website_url ?? "the website"}`,
      evidence: "live",
      result: `${analyze.detail || "The website was read."} ${view.facts.length} facts on file.`,
      saved: "Brand sources and extracted facts.",
      links,
    };
  }

  async function runFacts(): Promise<Outcome> {
    const brand = await growth<BrandView>("/brand");
    patch({ brand });
    const pending = brand.facts.filter((fact) => fact.state === "needs_review");
    const approved = brand.facts.filter((fact) => fact.state === "approved").length;
    const rejected = brand.facts.filter((fact) => fact.state === "rejected").length;
    const links = [{ label: "Open brand facts", href: "/growth/brand" }];
    if (pending.length > 0) {
      return {
        status: "needs_approval",
        service: SERVICE.facts,
        evidence: "local",
        result: `${pending.length} facts need a decision. ${approved} approved, ${rejected} rejected.`,
        saved: "Each decision is stored with the reviewer and audited.",
        links,
      };
    }
    return { status: "completed", service: SERVICE.facts, evidence: "local", result: `No facts are waiting. ${approved} approved, ${rejected} rejected.`, saved: "Reviewed facts with reviewer and time.", links };
  }

  async function runStrategy(): Promise<Outcome> {
    const [strategy, accounts] = await Promise.all([growth<StrategyView>("/strategy"), growth<GrowthAccount[]>("/accounts")]);
    patch({ strategy, accounts });
    const links = [{ label: "Open strategy", href: "/growth" }];
    if (strategy.draft) {
      return { status: "needs_approval", service: SERVICE.strategy, evidence: "deterministic", result: `Strategy version ${strategy.draft.version} is a draft waiting for approval.`, saved: "Draft strategy.", links };
    }
    const active = strategy.active;
    if (!active) return { status: "blocked", service: SERVICE.strategy, evidence: "local", result: "No content strategy exists yet.", saved: "Nothing was saved.", links };
    const weekly = Object.values(active.cadence).reduce((sum, row) => sum + row.posts_per_week, 0);
    return {
      status: "completed",
      service: SERVICE.strategy,
      evidence: "deterministic",
      result: `Version ${active.version} approved ${when(active.approved_at)}.\n${active.pillars.length} pillars, ${active.audiences.length} audiences, ${weekly} posts a week across ${accounts.length} accounts.`,
      saved: "Approved strategy with its content hash.",
      links,
    };
  }

  async function runCalendar(): Promise<Outcome> {
    let calendar = await growth<CalendarView>("/calendar");
    let planned = false;
    if (upcoming(calendar.items).length === 0) {
      await growth("/calendar/plan", send({}));
      calendar = await growth<CalendarView>("/calendar");
      planned = true;
    }
    patch({ calendar });
    const next = upcoming(calendar.items);
    const formats = next.reduce<Record<string, number>>((acc, item) => ({ ...acc, [item.format]: (acc[item.format] ?? 0) + 1 }), {});
    return {
      status: "completed",
      service: SERVICE.calendar,
      evidence: "deterministic",
      result: `${next.length} posts planned from now to ${when(calendar.end)}: ${counts(formats)}.\nBy status: ${counts(calendar.by_status)}.`,
      saved: planned ? "New calendar items from the planner." : "Read only. The plan already existed.",
      links: [{ label: "Open calendar", href: "/growth/calendar" }],
    };
  }

  async function runCreative(): Promise<Outcome> {
    const calendar = await growth<CalendarView>("/calendar");
    patch({ calendar });
    const next = upcoming(calendar.items);
    const mine = next.find((item) => item.id === ref.current.creative?.item_id && item.creative);
    const fresh = mine ? undefined : next.find((item) => item.format === "image" && item.status === "planned" && !item.creative);
    const existing = mine ?? next.find((item) => item.format === "image" && item.creative);
    const target = fresh ?? existing;
    if (!target) return { status: "blocked", service: SERVICE.creative, evidence: "local", result: "No upcoming image post is planned.", saved: "Nothing was rendered.", links: [] };
    const creative = fresh
      ? await growth<Creative>(`/calendar/${fresh.id}/creative`, { method: "POST" })
      : await growth<Creative>(`/creatives/${existing?.creative?.id}`);
    const shown = (["carousel", "reel"] as const)
      .map((format) => calendar.items.find((item) => item.format === format && item.creative?.status === "approved"))
      .filter((item): item is CalendarItem => Boolean(item?.creative));
    const showcase = await Promise.all(shown.map((item) => growth<Creative>(`/creatives/${item.creative?.id}`)));
    patch({ creative, showcase });
    const asset = creative.assets[0];
    return {
      status: creative.quality_state === "passed" ? "completed" : "blocked",
      service: `${SERVICE.creative}${asset ? `, template ${asset.template}` : ""}`,
      evidence: "deterministic",
      result: `${fresh ? "Rendered" : "Showing the existing"} "${creative.title}" for ${target.account_name} on ${when(target.planned_for)}.\nQuality checks ${creative.quality_state}. Caption by ${creative.generation}. ${showcase.length} existing carousel or Reel shown below.`,
      saved: `Creative version ${creative.version} with ${creative.assets.length} stored image asset(s), status ${creative.status}.`,
      links: [{ label: "Open studio", href: "/growth/studio" }],
    };
  }

  async function runSchedule(): Promise<Outcome> {
    const current = ref.current.creative;
    if (!current) return waiting(SERVICE.schedule, "Render the next image post first.");
    const creative = await growth<Creative>(`/creatives/${current.id}`);
    patch({ creative });
    const destination = creative.account ? `${creative.account.name} (${creative.account.platform}, ${creative.account.provenance})` : "no account";
    const links = [{ label: "Open calendar", href: "/growth/calendar" }];
    if (creative.quality_state !== "passed" || creative.claims.unsupported?.length) {
      return {
        status: "blocked",
        service: SERVICE.schedule,
        evidence: "local",
        result: `Not approvable here: ${creative.review_reasons.join(" ") || "quality checks did not pass."} Revise it in the studio.`,
        saved: "Nothing was changed.",
        links: [{ label: "Open studio", href: "/growth/studio" }],
      };
    }
    if (creative.status !== "approved") {
      return { status: "needs_approval", service: SERVICE.schedule, evidence: "local", result: `Version ${creative.version} is ${creative.status}. Approve it below to schedule it to ${destination}.`, saved: "Nothing is scheduled before approval.", links };
    }
    const schedule: ScheduleResult =
      creative.item_status === "scheduled"
        ? ref.current.schedule ?? { status: "scheduled", authorization: "already scheduled", detail: "", approval_id: "", planned_for: creative.planned_for }
        : await growth<ScheduleResult>(`/calendar/${creative.item_id}/schedule`, { method: "POST" });
    patch({ schedule });
    return {
      status: schedule.status === "scheduled" ? "completed" : "blocked",
      service: `${SERVICE.schedule} → ${destination}`,
      evidence: creative.account?.provenance === "fixture" ? "fixture" : "local",
      result: `Approved ${when(creative.approved_at)}. Scheduled for ${when(schedule.planned_for)} on ${destination}.\nPublish authorization: ${schedule.authorization}. ${schedule.detail}`,
      saved: `Calendar item status ${schedule.status}${schedule.approval_id ? `, publish approval ${schedule.approval_id}` : ""}.`,
      links,
    };
  }

  async function runPublish(): Promise<Outcome> {
    const creative = ref.current.creative;
    if (!creative || ref.current.schedule?.status !== "scheduled") return waiting(SERVICE.publish, "Approve and schedule the post first.");
    const result = await growth<PublishResult>(`/calendar/${creative.item_id}/publish`, { method: "POST" });
    const overview = await growth<Overview>("/overview");
    patch({ publish: result, overview });
    const mode = overview.automation.capabilities.publish_mode;
    if (result.published) {
      return { status: "completed", service: SERVICE.publish, evidence: "live", result: result.detail, saved: "Publication record with the Meta media ID.", links: [{ label: "Open performance", href: "/growth/performance" }] };
    }
    return {
      status: "blocked",
      service: `${SERVICE.publish} (publish mode ${mode})`,
      evidence: creative.account?.provenance === "fixture" ? "fixture" : "local",
      result: `${result.detail}\nLive publications in this workspace: ${overview.live_publication_count}.`,
      saved: `Calendar item marked ${result.status}. No publication was created.`,
      links: [{ label: "Open acceptance", href: "/growth/acceptance" }],
    };
  }

  async function runCampaign(): Promise<Outcome> {
    const [campaigns, attribution] = await Promise.all([call<Campaign[]>("/api/v1/lifecycle/campaigns"), growth<AttributionView>("/attribution?range=30d")]);
    const meta = campaigns.find((row) => /meta|facebook|instagram/i.test(`${row.channel} ${row.provider}`)) ?? null;
    patch({ campaign: meta, attribution });
    if (!meta) {
      return { status: "blocked", service: SERVICE.campaign, evidence: "local", result: "No Meta campaign proposal exists in this workspace.", saved: "Nothing was changed.", links: [{ label: "Open campaigns", href: "/campaigns" }] };
    }
    const lead = meta.enquiries.find((row) => row.lead_id);
    return {
      status: "completed",
      service: `${SERVICE.campaign} (${meta.provider || meta.channel})`,
      evidence: "local",
      result: `Draft "${meta.name}": ${meta.status}, activated ${meta.activated ? "yes" : "no"}, budget ${meta.budget}, spent ${meta.spent}.\n${meta.live_execution_note || "No live execution."}\nSocial enquiries in 30 days: ${attribution.enquiries.count}, of which ${attribution.enquiries.leads} became CRM leads.`,
      saved: "Read only. Nothing was activated and no money was spent.",
      links: [
        { label: "Open campaign", href: `/campaigns/${meta.id}` },
        ...(lead ? [{ label: "Open social lead", href: `/leads/${lead.lead_id}` }] : []),
      ],
    };
  }

  const runners: Record<SocialKey, () => Promise<Outcome>> = {
    brand: runBrand,
    facts: runFacts,
    strategy: runStrategy,
    calendar: runCalendar,
    creative: runCreative,
    schedule: runSchedule,
    publish: runPublish,
    campaign: runCampaign,
  };

  async function runFrom(start: SocialKey, only = false) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      for (let index = STEPS.findIndex((step) => step.key === start); index < STEPS.length; index += 1) {
        const step = STEPS[index];
        if (!step) break;
        setSelected(step.key);
        setOutcome(step.key, { status: "running", service: SERVICE[step.key], evidence: "local", result: "Running.", saved: "", links: [] });
        let outcome: Outcome;
        try {
          outcome = await runners[step.key]();
        } catch (err) {
          outcome = errorOutcome(err, SERVICE[step.key]);
        }
        setOutcome(step.key, outcome);
        if (only || !continues(outcome.status)) break;
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const runRef = useRef(runFrom);
  runRef.current = runFrom;
  useEffect(() => {
    if (run > 0) void runRef.current("brand");
  }, [run]);

  async function act(key: SocialKey, work: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    let failed: Outcome | null = null;
    try {
      await work();
    } catch (err) {
      failed = errorOutcome(err, SERVICE[key]);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
    if (failed) setOutcome(key, failed);
    else await runFrom(key);
  }

  function reviewFact(id: string, decision: "approve" | "reject") {
    void act("facts", async () => {
      await growth("/brand/facts/review", send({ fact_ids: [id], decision, note: `Decided on the guided live page (${decision}).` }));
    });
  }

  function approveStrategy(id: string) {
    void act("strategy", async () => {
      await growth(`/strategy/${id}/approve`, { method: "POST" });
    });
  }

  function approveCreative(id: string) {
    void act("schedule", async () => {
      await growth(`/creatives/${id}/review`, send({ decision: "approve", note: "Approved on the guided live page after reviewing the image, caption and checks." }));
    });
  }

  const step = STEPS.find((row) => row.key === selected) ?? STEPS[0];
  const outcome = outcomes[selected];

  function detail() {
    switch (selected) {
      case "brand":
        return data.brand ? (
          <Fact label={`Brand profile · ${data.brand.profile?.website_url ?? "no website"}`}>
            <p>
              {data.brand.profile?.company_name} · {data.brand.facts.length} facts · {data.brand.status}
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[var(--dim)]">
              {data.brand.facts.slice(0, 6).map((fact) => (
                <li key={fact.id}>
                  [{fact.category}] {fact.statement} <ProvenanceTag value={fact.method} />
                </li>
              ))}
            </ul>
          </Fact>
        ) : null;
      case "facts":
        return data.brand ? (
          <ul className="space-y-2">
            {data.brand.facts
              .filter((fact) => fact.state === "needs_review")
              .map((fact) => (
                <li key={fact.id} className="rounded-lg border border-[var(--amber)] p-3 text-sm">
                  <p>
                    [{fact.category}] {fact.statement}
                  </p>
                  <p className="text-xs text-[var(--dim)]">
                    Source: {fact.method} {fact.source_url} · evidence: {fact.evidence || "none recorded"}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Button onClick={() => reviewFact(fact.id, "approve")} disabled={busy}>
                      Approve
                    </Button>
                    <Button variant="line" onClick={() => reviewFact(fact.id, "reject")} disabled={busy}>
                      Reject
                    </Button>
                  </div>
                </li>
              ))}
          </ul>
        ) : null;
      case "strategy": {
        const strategy = data.strategy?.draft ?? data.strategy?.active;
        if (!strategy) return null;
        return (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <Fact label="Audience">{strategy.audiences.join(" · ") || "None"}</Fact>
              <Fact label="Objective">
                {strategy.objective} · optimise {strategy.optimization_metric} · {strategy.call_to_action}
              </Fact>
              <Fact label="Pillars">
                <ul className="list-disc pl-4">
                  {strategy.pillars.map((pillar) => (
                    <li key={pillar.key}>{pillar.name}</li>
                  ))}
                </ul>
              </Fact>
              <Fact label="Accounts and frequency">
                <ul className="space-y-1">
                  {(data.accounts ?? []).map((account) => (
                    <li key={account.id}>
                      {account.name} · {account.platform} · {strategy.cadence[account.id]?.posts_per_week ?? strategy.cadence[account.platform]?.posts_per_week ?? 0} a week <ProvenanceTag value={account.provenance} />
                    </li>
                  ))}
                </ul>
              </Fact>
            </div>
            {data.strategy?.draft ? (
              <Button onClick={() => approveStrategy(data.strategy?.draft?.id ?? "")} disabled={busy}>
                Approve strategy version {data.strategy.draft.version}
              </Button>
            ) : null}
          </div>
        );
      }
      case "calendar":
        return data.calendar ? (
          <table className="w-full text-sm">
            <thead className="text-left text-[var(--faint)]">
              <tr>
                <th className="py-1">When</th>
                <th className="py-1">Account</th>
                <th className="py-1">Format</th>
                <th className="py-1">Pillar</th>
                <th className="py-1">Status</th>
              </tr>
            </thead>
            <tbody>
              {upcoming(data.calendar.items)
                .slice(0, 10)
                .map((item) => (
                  <tr key={item.id} className="border-t border-[var(--line)]">
                    <td className="py-1.5">{when(item.planned_for)}</td>
                    <td className="py-1.5">{item.account_name}</td>
                    <td className="py-1.5">{item.format}</td>
                    <td className="py-1.5">{item.pillar_key.replaceAll("-", " ")}</td>
                    <td className="py-1.5">
                      <StatusTag status={item.status} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : null;
      case "creative":
        return data.creative ? (
          <div className="space-y-3">
            <CreativeCard creative={data.creative} />
            {(data.showcase ?? []).map((creative) => (
              <CreativeCard key={creative.id} creative={creative} />
            ))}
          </div>
        ) : null;
      case "schedule":
        return data.creative ? (
          <div className="space-y-3">
            <Fact label="Destination account">
              {data.creative.account ? (
                <>
                  {data.creative.account.name} · {data.creative.account.platform} <ProvenanceTag value={data.creative.account.provenance} />
                </>
              ) : (
                "None"
              )}
            </Fact>
            {data.creative.status !== "approved" && data.creative.quality_state === "passed" && !data.creative.claims.unsupported?.length ? (
              <Button onClick={() => approveCreative(data.creative?.id ?? "")} disabled={busy}>
                Approve this creative and schedule it
              </Button>
            ) : null}
          </div>
        ) : null;
      case "publish":
        return data.publish ? (
          <Fact label="Publisher response">
            <p>{data.publish.detail}</p>
            <p className="text-[var(--dim)]">published: {String(data.publish.published)}</p>
          </Fact>
        ) : null;
      case "campaign":
        return data.campaign ? (
          <div className="grid gap-3 md:grid-cols-2">
            <Fact label="Audience">
              {data.campaign.audience || "Not set"} · {data.campaign.geography || "no geography"}
            </Fact>
            <Fact label="Creative and offer">
              {data.campaign.offer_label || "No offer"} · creative {data.campaign.creative_status || "not assembled"} · ad {data.campaign.ad_status || "none"}
            </Fact>
            <Fact label="Budget">
              Budget {data.campaign.budget} · spent {data.campaign.spent} · objective {data.campaign.objective}
            </Fact>
            <Fact label="Status">
              {data.campaign.status} · activated {data.campaign.activated ? "yes" : "no"} · {data.campaign.assembly_status || "not assembled"}
              {data.campaign.assembly_blocker ? <p className="text-[var(--dim)]">{data.campaign.assembly_blocker}</p> : null}
            </Fact>
          </div>
        ) : null;
      default: {
        const unreachable: never = selected;
        return unreachable;
      }
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(260px,340px)_1fr]">
      <StepList steps={STEPS} outcomes={outcomes} selected={selected} onSelect={setSelected} />
      {step ? (
        <ResultPanel step={step} outcome={outcome}>
          {detail()}
          <div className="flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
            <Button variant="line" onClick={() => void runFrom(selected, true)} disabled={busy}>
              {outcome ? "Run this step again" : "Run this step"}
            </Button>
            {selected !== "campaign" ? (
              <Button variant="ghost" onClick={() => void runFrom(selected)} disabled={busy}>
                Continue from here
              </Button>
            ) : null}
          </div>
        </ResultPanel>
      ) : null}
    </div>
  );
}

"use client";

import type { DograhScriptState } from "@/components/dograh-test-panel";
import { Button } from "@/components/ui";
import { when } from "@/lib/format";
import {
  call,
  continues,
  errorOutcome,
  firstDraft,
  formToken,
  inboundMessage,
  latest,
  live,
  post,
  priceText,
  sentMessage,
  waiting,
  type Approval,
  type Assessment,
  type CaptureResult,
  type CommercialRecord,
  type Conversation,
  type DiscoveryRun,
  type DograhConfig,
  type EmailReadiness,
  type LeadJourney,
  type MailboxSync,
  type MailboxVerify,
  type Outcome,
  type PublicForm,
  type Research,
  type SalesContext,
  type StepDef,
} from "@/lib/live-demo";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CloseDetail,
  ContextDetail,
  DiscoveryDetail,
  DraftDetail,
  GmailDetail,
  ReplyDetail,
  ScoringDetail,
  VoiceDetail,
  type ScoredLead,
  type TestLeadInput,
} from "./sales-details";
import { ResultPanel, StepList } from "./steps";

type SalesKey = "context" | "discovery" | "scoring" | "draft" | "gmail" | "reply" | "voice" | "close";

const STEPS: StepDef<SalesKey>[] = [
  { key: "context", title: "Load product, plan and ICP", action: "Read the stored product, the running operating plan and its ideal customer profile." },
  {
    key: "discovery",
    title: "Find leads",
    action: "Run discovery for the ICP. A live vendor runs only when connected and authorized; otherwise labeled test candidates go through the same discovery service.",
  },
  { key: "scoring", title: "Save and score", action: "Score each saved lead with rules-v1 and assess qualification and outbound eligibility separately." },
  { key: "draft", title: "Research and first email", action: "Capture one controlled test lead you own, research its account and prepare the first email." },
  { key: "gmail", title: "Gmail test send", action: "Check Gmail readiness, show the exact email, and send it only after you approve." },
  { key: "reply", title: "Process the reply", action: "Read the reply from Gmail, or record a labeled simulated reply, then classify and route it." },
  { key: "voice", title: "Voice test call", action: "Load the Dograh browser test call. No phone number is dialed." },
  {
    key: "close",
    title: "Meeting, quotation and onboarding",
    action: "Show the meeting proposal and calendar gate, then the stored quotation, acceptance, close-won and onboarding records.",
  },
];

const SERVICE: Record<SalesKey, string> = {
  context: "Strategy records",
  discovery: "Discovery service",
  scoring: "rules-v1 scoring",
  draft: "Public capture form and orchestrator",
  gmail: "Gmail",
  reply: "Inbox sync, reply_intelligence and reply_router",
  voice: "Dograh browser widget",
  close: "Commercial records",
};

const LEAD_KEY = "jury-live-test-lead";
const WORKER_POLLS = 20;
const WORKER_POLL_MS = 1500;

type SalesData = {
  context?: SalesContext;
  discovery?: DiscoveryRun;
  scored?: ScoredLead[];
  testLeadId?: string;
  research?: Research | null;
  journey?: LeadJourney;
  readiness?: EmailReadiness;
  verify?: MailboxVerify;
  sync?: MailboxSync;
  dograh?: DograhConfig;
  voice?: Conversation[];
  commercial?: CommercialRecord | null;
};

function nextWorkerPoll(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, WORKER_POLL_MS));
}

function sentOutcome(journey: LeadJourney): Outcome | null {
  const sent = sentMessage(journey);
  if (sent) {
    const real = sent.provider === "gmail";
    return {
      status: real ? "completed" : "simulated",
      service: `Gmail API (${sent.provider})`,
      evidence: real ? "live" : "mock",
      result: real
        ? `Gmail accepted the email to ${journey.lead.email}. Message ID ${sent.provider_message_id}. Sent ${when(sent.sent_at)}.`
        : `The labeled mock mailbox recorded ${sent.provider_message_id}. No real email was sent.`,
      saved: "Outbound email record with the provider message ID, and a confirmed provider action.",
      links: [{ label: "Open conversation", href: "/conversations" }],
    };
  }
  const failed = latest(journey.messages, (row) => row.direction === "outbound" && ["FAILED", "RETRYING"].includes(row.status.toUpperCase()));
  if (failed) {
    return {
      status: failed.last_error.includes("CONFIGURATION") ? "blocked" : "failed",
      service: `Gmail API (${failed.provider})`,
      evidence: "local",
      result: `Not sent: ${failed.last_error || failed.status}`,
      saved: `Outbound email record with status ${failed.status}. No message ID was issued.`,
      links: [{ label: "Open approvals", href: "/automation/approvals" }],
    };
  }
  return null;
}

function replyOutcome(journey: LeadJourney): Outcome | null {
  const inbound = inboundMessage(journey);
  if (!inbound) return null;
  const simulated = inbound.provider.startsWith("mock");
  const intel = inbound.intelligence;
  const first = firstDraft(journey);
  const next: Approval | undefined = latest(journey.approvals, (row) => row.id !== first?.id && row.status === "pending");
  const calendar = latest(journey.recommendations, (row) => row.kind === "calendar");
  const intent = (intel.category ?? inbound.classification) || "UNCLASSIFIED";
  const model = intel.is_mock ? `${intel.provider ?? "mock"} (labeled mock model; keyword rules decided)` : intel.provider ?? "rules";
  const lines = [
    `Incoming: "${inbound.subject}" from ${inbound.from_addr}.`,
    `Intent: ${intent} by ${model}.`,
    next ? `Draft response waiting for approval: ${next.title}.` : calendar ? `${calendar.title}: ${calendar.body}` : "No draft response was created.",
    `Next action: ${journey.state?.next_action.replaceAll("_", " ") || "none"}. Nothing is sent without approval.`,
  ];
  return {
    status: simulated ? "simulated" : next ? "needs_approval" : "completed",
    service: simulated ? "Labeled mock mailbox → reply_intelligence → reply_router" : "Gmail inbox sync → reply_intelligence → reply_router",
    evidence: simulated ? "mock" : "live",
    result: lines.join("\n"),
    saved: `Inbound email record with its classification${next ? `, and approval "${next.title}" (pending)` : ""}.`,
    links: [
      { label: "Open approvals", href: "/automation/approvals" },
      { label: "Open conversation", href: "/conversations" },
    ],
  };
}

export function SalesWorkflow({ run }: { run: number }) {
  const [outcomes, setOutcomes] = useState<Partial<Record<SalesKey, Outcome>>>({});
  const [selected, setSelected] = useState<SalesKey>("context");
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<SalesData>({});
  const [focus, setFocus] = useState("");
  const ref = useRef<SalesData>({});
  const busyRef = useRef(false);

  const patch = useCallback((next: Partial<SalesData>) => {
    ref.current = { ...ref.current, ...next };
    setData(ref.current);
  }, []);

  const setOutcome = useCallback((key: SalesKey, outcome: Outcome) => {
    setOutcomes((prev) => ({ ...prev, [key]: outcome }));
  }, []);

  useEffect(() => {
    const stored = sessionStorage.getItem(LEAD_KEY);
    if (stored) patch({ testLeadId: stored });
  }, [patch]);

  async function journeyOf(leadId: string): Promise<LeadJourney> {
    const journey = await live<LeadJourney>(`/leads/${leadId}/journey`);
    patch({ journey });
    return journey;
  }

  async function runContext(): Promise<Outcome> {
    const context = await live<SalesContext>("/sales/context");
    patch({ context });
    const links = [
      { label: "Open ICPs", href: "/icps" },
      { label: "Open strategy", href: "/strategy" },
    ];
    if (context.blocker || !context.icp || !context.plan) {
      return { status: "blocked", service: SERVICE.context, evidence: "local", result: context.blocker || "No ICP or open operating plan.", saved: "Nothing was changed.", links };
    }
    const product = context.product ? `${context.product.name} (${priceText(context.product.list_price, context.product.currency)})` : "No product on the plan";
    return {
      status: "completed",
      service: "Stored product, operating plan and ICP",
      evidence: "local",
      result: `${product}\nICP: ${context.icp.name}\nPlan: ${context.plan.status} on ${context.plan.channel}`,
      saved: "Read only. Nothing was changed.",
      links,
    };
  }

  async function runDiscovery(): Promise<Outcome> {
    const context = ref.current.context ?? (await live<SalesContext>("/sales/context"));
    const result = await live<DiscoveryRun>(
      "/discovery/test-candidates",
      post({ icp_id: context.icp?.id ?? null, operating_plan_id: context.plan?.id ?? null }),
    );
    patch({ context, discovery: result });
    const duplicates = Object.values(result.skipped).reduce((sum, count) => sum + count, 0);
    const configured = result.configured_provider;
    const service = `${result.provider} through the discovery service. Configured provider: ${configured.provider}${configured.is_mock ? " (labeled mock)" : ""}`;
    if (result.failure_class) return { status: "failed", service, evidence: "fixture", result: result.reason, saved: "No people were created.", links: [] };
    if (result.prospects.length === 0) {
      return { status: "blocked", service, evidence: "fixture", result: result.reason || "No candidates were returned.", saved: "No people were created.", links: [] };
    }
    const first = result.prospects[0];
    const links = [{ label: "Open leads", href: "/leads" }, ...(first ? [{ label: `Open ${first.name}`, href: `/leads/${first.lead_id}` }] : [])];
    if (result.created > 0) {
      return {
        status: "completed",
        service,
        evidence: "local",
        result: `${result.reason}\n${result.created} people were saved in this pass.`,
        saved: `${result.created} new lead records, with the phone and email stored on each person.`,
        links,
      };
    }
    return {
      status: "simulated",
      service,
      evidence: "fixture",
      result: `Live discovery did not run: ${configured.reason}\n${result.reason}\n${result.created} saved, ${duplicates} already on file.`,
      saved: `${result.created} new lead records${duplicates ? `; ${duplicates} matched existing leads and were not recreated` : ""}.`,
      links,
    };
  }

  async function runScoring(): Promise<Outcome> {
    const prospects = ref.current.discovery?.prospects ?? [];
    if (prospects.length === 0) return waiting(SERVICE.scoring, "Run discovery first.");
    const rows = await Promise.all(
      prospects.map(async (prospect): Promise<ScoredLead> => {
        const [journey, assessment] = await Promise.all([
          live<LeadJourney>(`/leads/${prospect.lead_id}/journey`),
          call<Assessment>(`/api/v1/leads/${prospect.lead_id}/assessment`).catch(() => null),
        ]);
        return {
          leadId: prospect.lead_id,
          name: journey.lead.name,
          title: journey.lead.title,
          company: journey.lead.company_name,
          outcome: prospect.outcome,
          score: journey.score,
          assessment,
        };
      }),
    );
    rows.sort((a, b) => (b.score?.total ?? -1) - (a.score?.total ?? -1));
    patch({ scored: rows });
    setFocus(rows[0]?.leadId ?? "");
    const top = rows[0];
    const scored = rows.filter((row) => row.score);
    const qualified = rows.filter((row) => row.assessment?.sales_qualified).length;
    const outbound = rows.filter((row) => row.assessment?.outbound_eligible).length;
    return {
      status: "completed",
      service: `${top?.score?.version ?? "rules-v1"} scoring and qualification rules. No model is involved.`,
      evidence: "deterministic",
      result: `${scored.length} of ${rows.length} leads scored. Highest: ${top?.name ?? "none"} at ${top?.score?.total ?? "—"}/100.\n${qualified} sales-qualified, ${outbound} eligible for outbound email.`,
      saved: "One score row and one stored assessment per lead.",
      links: top ? [{ label: `Open ${top.name}`, href: `/leads/${top.leadId}` }] : [],
    };
  }

  async function runDraft(): Promise<Outcome> {
    const leadId = ref.current.testLeadId;
    if (!leadId) return waiting(SERVICE.draft, "Waiting for a test recipient you own. Fill in the form below.");
    let journey = await journeyOf(leadId);
    let research: Research | null = null;
    let researchNote = "the lead has no account record";
    if (journey.lead.account_id) {
      try {
        research = await call<Research>(`/api/v1/ai/research/accounts/${journey.lead.account_id}`, post());
      } catch (err) {
        researchNote = err instanceof Error ? err.message : "research failed";
      }
    }
    patch({ research });
    for (let attempt = 0; attempt < WORKER_POLLS && !firstDraft(journey); attempt += 1) {
      await nextWorkerPoll();
      journey = await journeyOf(leadId);
    }
    const draft = firstDraft(journey);
    const links = [{ label: "Open test lead", href: `/leads/${leadId}` }];
    const researchLine = research
      ? `Research: ${research.provider}${research.is_mock ? " (labeled mock; no AI model is configured)" : ""}.`
      : `Research skipped: ${researchNote}.`;
    if (!draft) {
      const reason = journey.state?.blocked_reason || (journey.state?.next_action ? `next action ${journey.state.next_action}` : "the worker has not processed the capture yet");
      return { status: "blocked", service: SERVICE.draft, evidence: "deterministic", result: `${researchLine}\nNo first email was prepared: ${reason}.`, saved: `Lead ${journey.lead.email}.`, links };
    }
    return {
      status: "completed",
      service: `Public capture form → orchestrator → ${draft.action_type}`,
      evidence: research && !research.is_mock ? "live" : "deterministic",
      result: `${researchLine}\nFirst email "${draft.subject}" prepared by ${draft.generation || "a deterministic template"}. Approval is ${draft.status}.`,
      saved: `Lead ${journey.lead.email} with recorded consent, and approval "${draft.title}".`,
      links: [...links, { label: "Open approvals", href: "/automation/approvals" }],
    };
  }

  async function runGmail(): Promise<Outcome> {
    const leadId = ref.current.testLeadId;
    if (!leadId) return waiting(SERVICE.gmail, "Capture a test lead first.");
    const [readiness, journey] = await Promise.all([live<EmailReadiness>(`/email-readiness?lead_id=${leadId}`), journeyOf(leadId)]);
    patch({ readiness });
    const done = sentOutcome(journey);
    if (done) return done;
    const draft = firstDraft(journey);
    const links = [{ label: "Connect Google", href: "/admin/integrations" }];
    if (!readiness.ready) {
      return {
        status: "blocked",
        service: `Gmail (EMAIL_PROVIDER=${readiness.mode})`,
        evidence: "local",
        result: `Not sent. ${readiness.blockers.join(" ")}\nFallback: the reply step can record a labeled simulated reply.`,
        saved: "Nothing was sent.",
        links,
      };
    }
    if (!draft || draft.status !== "pending") {
      return {
        status: "blocked",
        service: `Gmail API via ${readiness.mailbox}`,
        evidence: "local",
        result: draft ? `The first email approval is ${draft.status}. ${draft.decision_note}` : "No email is waiting for approval.",
        saved: "Nothing was sent.",
        links: [{ label: "Open approvals", href: "/automation/approvals" }],
      };
    }
    return {
      status: "needs_approval",
      service: `Gmail API via ${readiness.mailbox}`,
      evidence: "live",
      result: `Every check passed. One email to ${readiness.recipient} is waiting for your approval below.`,
      saved: "Nothing is sent until you approve.",
      links: [{ label: "Open approvals", href: "/automation/approvals" }],
    };
  }

  async function runReply(): Promise<Outcome> {
    const leadId = ref.current.testLeadId;
    if (!leadId) return waiting(SERVICE.reply, "Capture a test lead first.");
    const journey = await journeyOf(leadId);
    const done = replyOutcome(journey);
    if (done) return done;
    const sync = ref.current.sync;
    if (sync && (sync.status === "blocked" || sync.status === "failed")) {
      return {
        status: sync.status === "failed" ? "failed" : "blocked",
        service: `Gmail inbox sync (${sync.provider}${sync.is_mock ? ", labeled mock" : ""})`,
        evidence: "local",
        result: `No reply was read: ${sync.detail}\nFallback: record a labeled simulated reply below.`,
        saved: "Nothing was imported.",
        links: [{ label: "Connect Google", href: "/admin/integrations" }],
      };
    }
    return waiting(
      SERVICE.reply,
      sentMessage(journey)
        ? `Reply to "${sentMessage(journey)?.subject}" from ${journey.lead.email}, then press Read replies from Gmail.`
        : "No reply yet. Without a sent Gmail message, record a labeled simulated reply below.",
    );
  }

  async function runVoice(): Promise<Outcome> {
    const [config, conversations] = await Promise.all([
      call<DograhConfig>("/api/v1/lifecycle/dograh/browser-test"),
      call<Conversation[]>("/api/v1/lifecycle/conversations").catch(() => [] as Conversation[]),
    ]);
    const voice = conversations.filter((row) => row.channel === "voice");
    patch({ dograh: config, voice });
    const links = [{ label: "Open Test Call", href: "/automation/test-call" }];
    if (!config.ready) {
      return { status: "blocked", service: SERVICE.voice, evidence: "local", result: `${config.reason}\nEarlier evidence: ${voice.length} stored voice conversations. Nothing was dialed.`, saved: "Nothing was saved.", links };
    }
    return { status: "running", service: SERVICE.voice, evidence: "live", result: "Loading the Dograh widget in this browser.", saved: "Nothing is saved by a browser test call.", links };
  }

  const onScriptState = useCallback(
    (state: DograhScriptState) => {
      const config = ref.current.dograh;
      if (!config?.ready || state === "idle") return;
      let host = "the Dograh website";
      try {
        host = new URL(config.voice_widget_src || config.chat_widget_src).host;
      } catch {
        host = "the Dograh website";
      }
      const evidence = `Earlier evidence: ${ref.current.voice?.length ?? 0} stored voice conversations.`;
      const links = [{ label: "Open Test Call", href: "/automation/test-call" }];
      if (state === "loading") {
        setOutcome("voice", { status: "running", service: `Dograh widget from ${host}`, evidence: "live", result: "Loading the Dograh widget in this browser.", saved: "Nothing is saved by a browser test call.", links });
      } else if (state === "ready") {
        setOutcome("voice", {
          status: "completed",
          service: `Dograh widget from ${host}`,
          evidence: "live",
          result: "The Dograh widget loaded. Press Start test call to talk to the agent in this browser. No phone number is dialed.",
          saved: "Nothing is saved by a browser test call.",
          links,
        });
      } else if (state === "error") {
        setOutcome("voice", {
          status: "blocked",
          service: `Dograh widget from ${host}`,
          evidence: "local",
          result: `The Dograh widget did not load from ${host}. Dograh is not reachable from this browser.\n${evidence} Nothing was dialed.`,
          saved: "Nothing was saved.",
          links,
        });
      } else {
        const unreachable: never = state;
        return unreachable;
      }
    },
    [setOutcome],
  );

  async function runClose(): Promise<Outcome> {
    const leadId = ref.current.testLeadId;
    const [commercial] = await Promise.all([
      live<CommercialRecord | null>("/commercial"),
      leadId ? journeyOf(leadId) : Promise.resolve(null),
      leadId && !ref.current.readiness ? live<EmailReadiness>(`/email-readiness?lead_id=${leadId}`).then((readiness) => patch({ readiness })) : Promise.resolve(),
    ]);
    patch({ commercial });
    if (!commercial) {
      return { status: "blocked", service: SERVICE.close, evidence: "local", result: "No accepted quotation or close-won record exists in this workspace.", saved: "Nothing was changed.", links: [{ label: "Open commercial", href: "/commercial" }] };
    }
    const sample = Boolean(commercial.quote?.fixture || commercial.acceptance?.fixture);
    const links = [
      ...(commercial.quote ? [{ label: "Open quotation", href: `/commercial/quotes/${commercial.quote.id}` }] : []),
      ...(commercial.opportunity ? [{ label: "Open opportunity", href: `/opportunities/${commercial.opportunity.id}` }] : []),
      ...(commercial.customer ? [{ label: "Open customer", href: `/customers/${commercial.customer.id}` }] : []),
      { label: "Open onboarding", href: "/onboarding" },
    ];
    const quote = commercial.quote;
    return {
      status: sample ? "simulated" : "completed",
      service: "Stored quotation, acceptance, purchase and onboarding records",
      evidence: sample ? "fixture" : "local",
      result: [
        quote ? `Quotation ${quote.offer_label}: ${quote.currency} ${quote.total} (${quote.status}).` : "No quotation.",
        commercial.acceptance ? `Acceptance: ${commercial.acceptance.source}, ${commercial.acceptance.review_state}${sample ? " (sample for the fictional demo)" : ""}.` : "No acceptance.",
        commercial.opportunity ? `Opportunity ${commercial.opportunity.name}: ${commercial.opportunity.stage.replaceAll("_", " ")}.` : "",
        commercial.onboarding ? `Onboarding ${commercial.onboarding.status}: ${commercial.onboarding.next_action}` : "No onboarding plan.",
        commercial.payment,
      ]
        .filter(Boolean)
        .join("\n"),
      saved: "Read only. These records were created earlier through the authorized quotation and close paths.",
      links,
    };
  }

  const runners: Record<SalesKey, () => Promise<Outcome>> = {
    context: runContext,
    discovery: runDiscovery,
    scoring: runScoring,
    draft: runDraft,
    gmail: runGmail,
    reply: runReply,
    voice: runVoice,
    close: runClose,
  };

  async function runFrom(start: SalesKey, only = false) {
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
    if (run > 0) void runRef.current("context");
  }, [run]);

  async function act(key: SalesKey, work: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setOutcome(key, { status: "running", service: SERVICE[key], evidence: "local", result: "Running.", saved: "", links: [] });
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

  function captureTestLead(input: TestLeadInput) {
    void act("draft", async () => {
      const forms = await call<PublicForm[]>("/api/v1/acquisition/form-keys");
      const form = forms.find((row) => row.status === "active" && row.url);
      if (!form) throw new Error("No active public form exists in this workspace.");
      const capture = await call<CaptureResult>(
        `/api/v1/public/forms/${encodeURIComponent(formToken(form.url))}/capture`,
        post({
          first_name: input.firstName.trim(),
          last_name: input.lastName.trim(),
          email: input.email.trim(),
          company_name: input.company.trim(),
          title: "Test recipient",
          request_note: input.note.trim(),
          consent_email: true,
          channel: "website",
          campaign: "jury-live-test",
          landing_page: "/jury-live",
        }),
      );
      const leadId = capture.lead?.id ?? capture.capture.lead_id;
      if (!leadId) throw new Error(`The enquiry was held (${capture.capture.status}). A name, email, request and consent are required.`);
      sessionStorage.setItem(LEAD_KEY, leadId);
      patch({ testLeadId: leadId, journey: undefined, readiness: undefined, verify: undefined, sync: undefined, research: undefined });
    });
  }

  function resetTestLead() {
    sessionStorage.removeItem(LEAD_KEY);
    patch({ testLeadId: undefined, journey: undefined, readiness: undefined, verify: undefined, sync: undefined, research: undefined });
    setOutcomes((prev) => ({ ...prev, draft: undefined, gmail: undefined, reply: undefined }));
    setSelected("draft");
  }

  function verifyMailbox() {
    void act("gmail", async () => {
      patch({ verify: await live<MailboxVerify>("/mailbox/verify", post()) });
    });
  }

  function approveSend(approvalId: string) {
    const recipient = ref.current.readiness?.recipient ?? "";
    void act("gmail", async () => {
      await call<Approval>(`/api/v1/ai/approvals/${approvalId}/decide`, post({ decision: "approve", note: `Approved on the guided live page: one test email to ${recipient}.` }));
    });
  }

  function syncReplies() {
    void act("reply", async () => {
      patch({ sync: await live<MailboxSync>("/mailbox/sync", post()) });
    });
  }

  function simulateReply(text: string) {
    const journey = ref.current.journey;
    if (!journey) return;
    const sent = sentMessage(journey) ?? latest(journey.messages, (row) => row.direction === "outbound");
    const subject = sent?.subject ?? firstDraft(journey)?.subject ?? "Your enquiry";
    void act("reply", async () => {
      await call("/api/v1/integrations/inbox/simulate", post({
        from_addr: journey.lead.email,
        to_addrs: [ref.current.readiness?.mailbox || "mock-inbox@northstar.example"],
        subject: `Re: ${subject}`,
        body_text: text.trim(),
        thread_id: sent?.provider_thread_id ?? "",
      }));
    });
  }

  const step = STEPS.find((row) => row.key === selected) ?? STEPS[0];
  const outcome = outcomes[selected];

  function detail() {
    switch (selected) {
      case "context":
        return <ContextDetail context={data.context} />;
      case "discovery":
        return <DiscoveryDetail run={data.discovery} />;
      case "scoring":
        return <ScoringDetail rows={data.scored} focus={focus} onFocus={setFocus} />;
      case "draft":
        return <DraftDetail journey={data.journey} research={data.research} testLeadId={data.testLeadId} busy={busy} onCapture={captureTestLead} onReset={resetTestLead} />;
      case "gmail":
        return <GmailDetail readiness={data.readiness} journey={data.journey} verify={data.verify} busy={busy} onVerify={verifyMailbox} onApprove={approveSend} />;
      case "reply":
        return <ReplyDetail journey={data.journey} sync={data.sync} busy={busy} onSync={syncReplies} onSimulate={simulateReply} />;
      case "voice":
        return <VoiceDetail config={data.dograh} voice={data.voice} onScriptState={onScriptState} />;
      case "close":
        return <CloseDetail commercial={data.commercial} journey={data.journey} readiness={data.readiness} />;
      default: {
        const unreachable: never = selected;
        return unreachable;
      }
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(260px,340px)_1fr]">
      <div className="space-y-3">
        <StepList steps={STEPS} outcomes={outcomes} selected={selected} onSelect={setSelected} />
      </div>
      {step ? (
        <ResultPanel step={step} outcome={outcome}>
          {detail()}
          <div className="flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
            <Button variant="line" onClick={() => void runFrom(selected, true)} disabled={busy}>
              {outcome ? "Run this step again" : "Run this step"}
            </Button>
            {selected !== "close" ? (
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

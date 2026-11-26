"use client";

import { DograhTestPanel, type DograhScriptState } from "@/components/dograh-test-panel";
import { Badge, Button, CheckField, Field, Input, Textarea } from "@/components/ui";
import { when } from "@/lib/format";
import {
  firstDraft,
  inboundMessage,
  latest,
  priceText,
  sentMessage,
  type Assessment,
  type CommercialRecord,
  type Conversation,
  type DiscoveryRun,
  type DograhConfig,
  type EmailReadiness,
  type JourneyScore,
  type LeadJourney,
  type MailboxSync,
  type MailboxVerify,
  type Research,
  type SalesContext,
} from "@/lib/live-demo";
import { useState } from "react";
import { Fact } from "./steps";

export type ScoredLead = {
  leadId: string;
  name: string;
  title: string;
  company: string;
  outcome: string;
  score: JourneyScore | null;
  assessment: Assessment | null;
};

export type TestLeadInput = { firstName: string; lastName: string; email: string; company: string; note: string };

const QUESTION_REPLY = "Thanks for the quick reply. What would a cloud migration assessment for our three warehouse sites involve?";
const MEETING_REPLY = "Thanks. Could we meet next week to go through our warehouse systems?";

function list(values: string[]): string {
  return values.length ? values.join(", ") : "Not set";
}

export function ContextDetail({ context }: { context?: SalesContext }) {
  if (!context) return null;
  const { icp, plan, product } = context;
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Fact label="Product">
        {product ? (
          <>
            <p className="font-semibold">{product.name}</p>
            <p className="text-[var(--dim)]">{product.sku} · {priceText(product.list_price, product.currency)}</p>
          </>
        ) : (
          "The plan has no product."
        )}
      </Fact>
      <Fact label="Operating plan">
        {plan ? (
          <>
            <p className="font-semibold">{plan.status} · {plan.channel}</p>
            <p className="text-[var(--dim)]">Next: {plan.next_action || "none"}</p>
            {plan.blocker ? <p className="text-[var(--red)]">{plan.blocker}</p> : null}
          </>
        ) : (
          "No open plan."
        )}
      </Fact>
      <Fact label="Ideal customer profile">
        {icp ? (
          <>
            <p className="font-semibold">{icp.name}</p>
            <p className="text-[var(--dim)]">Industries: {list(icp.industries)}</p>
            <p className="text-[var(--dim)]">Regions: {list(icp.geographies)}</p>
            <p className="text-[var(--dim)]">Roles: {list(icp.personas)}</p>
            <p className="text-[var(--dim)]">
              Size: {icp.min_employees ?? "?"}–{icp.max_employees ?? "?"} employees
            </p>
          </>
        ) : (
          "No ICP."
        )}
      </Fact>
    </div>
  );
}

export function DiscoveryDetail({ run }: { run?: DiscoveryRun }) {
  if (!run) return null;
  return (
    <div className="space-y-3">
      <Fact label="Configured discovery provider">
        <p>
          {run.configured_provider.provider} · {run.configured_provider.is_mock ? "labeled mock" : run.configured_provider.connected ? "connected" : "not connected"}
        </p>
        <p className="text-[var(--dim)]">{run.configured_provider.reason}</p>
      </Fact>
      <table className="w-full text-sm">
        <thead className="text-left text-[var(--faint)]">
          <tr>
            <th className="py-1">Candidate</th>
            <th className="py-1">Outcome</th>
            <th className="py-1">Source reference</th>
          </tr>
        </thead>
        <tbody>
          {run.prospects.map((row) => (
            <tr key={row.lead_id} className="border-t border-[var(--line)]">
              <td className="py-1.5">{row.name}</td>
              <td className="py-1.5">
                <Badge tone={row.outcome === "created" ? "ok" : "neutral"}>{row.outcome === "created" ? "Saved" : row.outcome.replaceAll("_", " ")}</Badge>
              </td>
              <td className="py-1.5 text-[var(--dim)]">{row.provider_ref}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ScoreBars({ score }: { score: JourneyScore }) {
  return (
    <div className="space-y-2">
      {score.factors.map((factor) => (
        <div key={factor.key}>
          <div className="flex justify-between text-xs text-[var(--dim)]">
            <span>{factor.label}</span>
            <span className="num">
              {factor.points} / {factor.max}
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded bg-[var(--raised)]">
            <div
              className="h-1.5 rounded bg-[var(--brand)] transition-all duration-500"
              style={{ width: `${factor.max ? Math.round((factor.points / factor.max) * 100) : 0}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ScoringDetail({ rows, focus, onFocus }: { rows?: ScoredLead[]; focus: string; onFocus: (id: string) => void }) {
  if (!rows || rows.length === 0) return null;
  const current = rows.find((row) => row.leadId === focus) ?? rows[0];
  return (
    <div className="space-y-4">
      <table className="w-full text-sm">
        <thead className="text-left text-[var(--faint)]">
          <tr>
            <th className="py-1">Lead</th>
            <th className="py-1">Score</th>
            <th className="py-1">Qualification</th>
            <th className="py-1">Outbound</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.leadId}
              className={`cursor-pointer border-t border-[var(--line)] ${row.leadId === current?.leadId ? "bg-[var(--brand-bg)]" : ""}`}
              onClick={() => onFocus(row.leadId)}
            >
              <td className="py-1.5">
                <p>{row.name}</p>
                <p className="text-xs text-[var(--dim)]">{row.title} · {row.company}</p>
              </td>
              <td className="num py-1.5">{row.score ? `${row.score.total}/100` : "Not scored"}</td>
              <td className="py-1.5">
                {row.assessment ? (
                  <Badge tone={row.assessment.sales_qualified ? "ok" : row.assessment.not_a_fit ? "rose" : "gold"}>
                    {row.assessment.sales_qualified ? "Sales qualified" : row.assessment.not_a_fit ? "Not a fit" : `Facts ${row.assessment.coverage_known}/${row.assessment.coverage_required}`}
                  </Badge>
                ) : (
                  "Not assessed"
                )}
              </td>
              <td className="py-1.5">
                {row.assessment ? (
                  <Badge tone={row.assessment.outbound_eligible ? "ok" : "rose"}>{row.assessment.outbound_eligible ? "Eligible" : "Not eligible"}</Badge>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {current?.score ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Fact label={`${current.name}: ${current.score.total}/100 · ${current.score.version} · confidence ${current.score.confidence}%`}>
            <ScoreBars score={current.score} />
          </Fact>
          <Fact label="Evidence and provenance">
            <ul className="list-disc space-y-1 pl-4 text-[var(--dim)]">
              {current.score.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            {current.assessment ? (
              <p className="mt-2 text-[var(--dim)]">
                Qualification ({current.assessment.rules_version}): {current.assessment.next_action.replaceAll("_", " ") || "none"}. Outbound needs recorded email consent; discovered people have none.
              </p>
            ) : null}
          </Fact>
        </div>
      ) : null}
    </div>
  );
}

export function TestLeadForm({ busy, onCapture }: { busy: boolean; onCapture: (input: TestLeadInput) => void }) {
  const [input, setInput] = useState<TestLeadInput>({
    firstName: "",
    lastName: "",
    email: "",
    company: "",
    note: "Jury live test. Please send one test email to this address.",
  });
  const [owned, setOwned] = useState(false);
  const set = (key: keyof TestLeadInput) => (event: { target: { value: string } }) => setInput((prev) => ({ ...prev, [key]: event.target.value }));
  const valid = owned && input.firstName.trim() && input.lastName.trim() && /.+@.+\..+/.test(input.email.trim()) && input.note.trim();
  return (
    <form
      className="space-y-3 rounded-lg border border-[var(--line)] p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onCapture(input);
      }}
    >
      <p className="text-sm text-[var(--dim)]">
        Use an inbox you own that is not the connected sending mailbox. It enters through the public form with your consent, like any enquiry.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="First name">
          <Input value={input.firstName} onChange={set("firstName")} required />
        </Field>
        <Field label="Last name">
          <Input value={input.lastName} onChange={set("lastName")} required />
        </Field>
        <Field label="Test recipient email (yours)">
          <Input type="email" value={input.email} onChange={set("email")} required />
        </Field>
        <Field label="Company">
          <Input value={input.company} onChange={set("company")} />
        </Field>
      </div>
      <Field label="Request">
        <Textarea rows={2} value={input.note} onChange={set("note")} required />
      </Field>
      <CheckField label="I own this inbox and agree to receive test email at it." checked={owned} onChange={(event) => setOwned(event.target.checked)} />
      <Button type="submit" disabled={busy || !valid}>
        Capture test lead
      </Button>
    </form>
  );
}

export function DraftDetail({
  journey,
  research,
  testLeadId,
  busy,
  onCapture,
  onReset,
}: {
  journey?: LeadJourney;
  research?: Research | null;
  testLeadId?: string;
  busy: boolean;
  onCapture: (input: TestLeadInput) => void;
  onReset: () => void;
}) {
  if (!testLeadId) return <TestLeadForm busy={busy} onCapture={onCapture} />;
  const draft = journey ? firstDraft(journey) : undefined;
  return (
    <div className="space-y-3">
      {journey ? (
        <Fact label="Controlled test lead">
          <p>
            {journey.lead.name} · {journey.lead.email} · {journey.lead.company_name || "no company"}
          </p>
          <p className="text-[var(--dim)]">
            Source {journey.lead.source} · consent {journey.lead.consent_email ? "recorded" : "missing"} · state {journey.state?.state ?? "none"}
          </p>
        </Fact>
      ) : null}
      {research ? (
        <Fact label={`Account research · ${research.provider}${research.is_mock ? " (labeled mock, no AI model configured)" : ""}`}>
          <p>
            {research.account?.name || "Unnamed account"} · {research.account?.domain || "no domain"} · industry {research.account?.industry || "unknown"} ·{" "}
            {research.account?.employee_count ?? "unknown"} employees
          </p>
          <p className="text-[var(--dim)]">Read from: {(research.sources ?? []).map((source) => source.replace("tool:", "")).join(", ") || "no sources"}</p>
          {research.is_mock ? (
            <p className="mt-1 text-[var(--amber)]">No AI model is configured, so no research brief was written. Only the stored facts above are shown.</p>
          ) : (
            <p className="mt-1 whitespace-pre-line text-[var(--dim)]">{research.brief}</p>
          )}
        </Fact>
      ) : null}
      {draft ? (
        <Fact label={`First email · ${draft.generation || "deterministic template"} · approval ${draft.status}`}>
          <p className="font-semibold">{draft.subject}</p>
          <p className="mt-1 whitespace-pre-line text-[var(--dim)]">{draft.message}</p>
        </Fact>
      ) : null}
      <Button variant="ghost" onClick={onReset} disabled={busy}>
        Use a different test recipient
      </Button>
    </div>
  );
}

export function GmailDetail({
  readiness,
  journey,
  verify,
  busy,
  onVerify,
  onApprove,
}: {
  readiness?: EmailReadiness;
  journey?: LeadJourney;
  verify?: MailboxVerify;
  busy: boolean;
  onVerify: () => void;
  onApprove: (approvalId: string) => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  if (!readiness) return null;
  const draft = journey ? firstDraft(journey) : undefined;
  const sent = journey ? sentMessage(journey) : undefined;
  const canApprove = readiness.ready && draft?.status === "pending" && !sent;
  return (
    <div className="space-y-3">
      <ul className="space-y-1.5 text-sm">
        {readiness.checks.map((check) => (
          <li key={check.key} className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-1.5">
            <span>
              {check.label}
              <span className="block text-xs text-[var(--dim)]">{check.detail}</span>
            </span>
            <Badge tone={check.ok ? "ok" : check.blocking ? "rose" : "gold"}>{check.ok ? "Ready" : check.blocking ? "Blocked" : "Optional"}</Badge>
          </li>
        ))}
      </ul>
      {!readiness.ready ? (
        <p className="text-sm text-[var(--dim)]">
          Redirect URI to register on the Google OAuth client: <code>{readiness.redirect_uri}</code>
        </p>
      ) : null}
      {verify ? (
        <Fact label={`Mailbox check · ${verify.status}`}>
          <p>{verify.detail}</p>
          {verify.redirect_uri_accepted === false ? <p className="text-[var(--red)]">Google rejects this redirect URI today.</p> : null}
        </Fact>
      ) : null}
      <Button variant="line" onClick={onVerify} disabled={busy}>
        Check the mailbox with Google
      </Button>
      {draft ? (
        <Fact label="Exact email">
          <p>
            <span className="text-[var(--dim)]">To:</span> {readiness.recipient}
          </p>
          <p>
            <span className="text-[var(--dim)]">From:</span> {readiness.mailbox || "No mailbox connected"}
          </p>
          <p>
            <span className="text-[var(--dim)]">Subject:</span> {draft.subject}
          </p>
          <p className="mt-2 whitespace-pre-line">{draft.message}</p>
        </Fact>
      ) : null}
      {sent ? (
        <Fact label={`Sent · ${sent.provider}`}>
          <p>Message ID: <code>{sent.provider_message_id}</code></p>
          <p className="text-[var(--dim)]">Sent {when(sent.sent_at)}</p>
        </Fact>
      ) : null}
      {canApprove && draft ? (
        <div className="space-y-2 rounded-lg border border-[var(--amber)] p-3">
          <CheckField
            label={`I own ${readiness.recipient} and approve sending exactly this one email.`}
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <Button onClick={() => onApprove(draft.id)} disabled={busy || !confirmed}>
            Approve and send this one email
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function ReplyDetail({
  journey,
  sync,
  busy,
  onSync,
  onSimulate,
}: {
  journey?: LeadJourney;
  sync?: MailboxSync;
  busy: boolean;
  onSync: () => void;
  onSimulate: (text: string) => void;
}) {
  const [text, setText] = useState(QUESTION_REPLY);
  if (!journey) return null;
  const inbound = inboundMessage(journey);
  const first = firstDraft(journey);
  const next = latest(journey.approvals, (row) => row.id !== first?.id && row.status === "pending");
  const calendarNote = latest(journey.recommendations, (row) => row.kind === "calendar");
  const intel = inbound?.intelligence ?? {};
  return (
    <div className="space-y-3">
      {inbound ? (
        <>
          <Fact label={`Incoming email · ${inbound.provider}${inbound.provider === "mock-email" ? " (simulated, labeled)" : ""}`}>
            <p>
              <span className="text-[var(--dim)]">From:</span> {inbound.from_addr}
            </p>
            <p>
              <span className="text-[var(--dim)]">Subject:</span> {inbound.subject}
            </p>
            <p className="mt-1 whitespace-pre-line">{inbound.body_text}</p>
          </Fact>
          <div className="grid gap-3 md:grid-cols-2">
            <Fact label={`Intent · ${intel.provider ?? "rules"}${intel.is_mock ? " (labeled mock model, keyword rules decide)" : ""}`}>
              <p className="font-semibold">{(intel.category ?? inbound.classification) || "Unclassified"}</p>
              <p className="text-[var(--dim)]">
                Confidence {typeof intel.confidence === "number" ? `${Math.round(intel.confidence * 100)}%` : "not recorded"}
                {intel.needs_human ? " · needs a person" : ""}
              </p>
            </Fact>
            <Fact label="Next action">
              <p>{journey.state?.next_action.replaceAll("_", " ") || "None"}</p>
              {journey.state?.blocked_reason ? <p className="text-[var(--dim)]">{journey.state.blocked_reason}</p> : null}
            </Fact>
          </div>
          {next ? (
            <Fact label={`Draft response · approval ${next.status}`}>
              <p className="font-semibold">{next.title}</p>
              <p className="text-[var(--dim)]">{next.subject}</p>
              <p className="mt-1 whitespace-pre-line">{next.message}</p>
              <p className="mt-2 text-[var(--amber)]">Nothing is sent until a person approves this in the approval inbox. This page never sends a second email.</p>
            </Fact>
          ) : null}
          {calendarNote ? (
            <Fact label="Meeting proposal">
              <p>{calendarNote.title}</p>
              <p className="text-[var(--dim)]">{calendarNote.body}</p>
            </Fact>
          ) : null}
        </>
      ) : null}
      {sync ? (
        <Fact label={`Gmail sync · ${sync.status}`}>
          <p>{sync.detail}</p>
        </Fact>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="line" onClick={onSync} disabled={busy}>
          Read replies from Gmail
        </Button>
      </div>
      {!inbound ? (
        <div className="space-y-2 rounded-lg border border-[var(--line)] p-3">
          <p className="text-sm text-[var(--dim)]">
            Fallback when Gmail is not connected: record a reply through the labeled mock mailbox. It is stored as provider mock-email, then classified and routed by the same services.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setText(QUESTION_REPLY)}>
              Asks a question
            </Button>
            <Button variant="ghost" onClick={() => setText(MEETING_REPLY)}>
              Asks to meet
            </Button>
          </div>
          <Textarea rows={2} value={text} onChange={(event) => setText(event.target.value)} />
          <Button variant="line" onClick={() => onSimulate(text)} disabled={busy || !text.trim()}>
            Record a simulated reply
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function VoiceDetail({
  config,
  voice,
  onScriptState,
}: {
  config?: DograhConfig;
  voice?: Conversation[];
  onScriptState: (state: DograhScriptState) => void;
}) {
  if (!config) return null;
  return (
    <div className="space-y-3">
      <DograhTestPanel onScriptState={onScriptState} />
      <Fact label="Earlier voice evidence in this workspace">
        {voice && voice.length > 0 ? (
          <ul className="space-y-1">
            {voice.slice(0, 3).map((row) => (
              <li key={row.id}>
                {when(row.created_at)} · {row.provider}
                {row.is_mock ? " (labeled mock)" : ""} · {row.call_status || row.status} · {row.summary}
              </li>
            ))}
          </ul>
        ) : (
          <p>No voice conversation is stored here. Nothing was dialed.</p>
        )}
      </Fact>
    </div>
  );
}

function slotsOf(payload: string): { start: string; end: string }[] {
  try {
    const parsed = JSON.parse(payload) as { slots?: { start: string; end: string }[] };
    return Array.isArray(parsed.slots) ? parsed.slots : [];
  } catch {
    return [];
  }
}

export function CloseDetail({ commercial, journey, readiness }: { commercial?: CommercialRecord | null; journey?: LeadJourney; readiness?: EmailReadiness }) {
  const proposal = journey ? latest(journey.approvals, (row) => row.title.startsWith("Propose meeting times")) : undefined;
  const calendarNote = journey ? latest(journey.recommendations, (row) => row.kind === "calendar") : undefined;
  const calendar = readiness?.checks.find((check) => check.key === "calendar");
  return (
    <div className="space-y-3">
      <Fact label="Meeting proposal">
        {proposal ? (
          <>
            <p>
              {proposal.title} · approval {proposal.status}
            </p>
            <ul className="mt-1 list-disc pl-4 text-[var(--dim)]">
              {slotsOf(proposal.payload_json).map((slot) => (
                <li key={slot.start}>
                  {when(slot.start)} to {when(slot.end)}
                </li>
              ))}
            </ul>
          </>
        ) : calendarNote ? (
          <p>
            {calendarNote.title}. {calendarNote.body}
          </p>
        ) : (
          <p>No meeting proposal yet. One is drafted when a reply asks to meet.</p>
        )}
        <p className="mt-2 text-[var(--dim)]">
          Google Calendar: {calendar ? calendar.detail : "not checked"} Booking always needs its own approval. This page does not book.
        </p>
        {journey?.meetings.map((meeting) => (
          <p key={meeting.id}>
            {meeting.title} · {meeting.status} · {meeting.provider}
            {meeting.is_mock ? " (labeled mock)" : ""} {meeting.blocker}
          </p>
        ))}
      </Fact>
      {commercial ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Fact label={`Quotation${commercial.quote?.fixture ? " · sample" : ""}`}>
            {commercial.quote ? (
              <>
                <p className="font-semibold">
                  {commercial.quote.offer_label} · {commercial.quote.status}
                </p>
                <p className="text-[var(--dim)]">
                  {commercial.quote.currency} {commercial.quote.subtotal} less {commercial.quote.discount_pct}% plus {commercial.quote.tax_pct}% tax = {commercial.quote.currency} {commercial.quote.total}
                </p>
              </>
            ) : (
              "No quotation."
            )}
          </Fact>
          <Fact label={`Acceptance${commercial.acceptance?.fixture ? " · sample" : ""}`}>
            {commercial.acceptance ? (
              <>
                <p>
                  {commercial.acceptance.source} · {commercial.acceptance.relationship.replaceAll("_", " ")} · {commercial.acceptance.review_state}
                </p>
                <p className="text-[var(--dim)]">{commercial.acceptance.evidence}</p>
              </>
            ) : (
              "No acceptance recorded."
            )}
          </Fact>
          <Fact label="Close-won">
            <p>
              {commercial.opportunity ? `${commercial.opportunity.name} · ${commercial.opportunity.stage.replaceAll("_", " ")}` : "No opportunity"}
            </p>
            <p className="text-[var(--dim)]">
              Purchase {commercial.purchase.status} · {commercial.purchase.currency} {commercial.purchase.amount}. {commercial.purchase.evidence_note}
            </p>
            <p className="mt-1 text-[var(--amber)]">{commercial.payment}</p>
          </Fact>
          <Fact label="Onboarding">
            {commercial.onboarding ? (
              <>
                <p>
                  {commercial.onboarding.status} · {Object.entries(commercial.onboarding.milestones).map(([key, count]) => `${count} ${key}`).join(", ")}
                </p>
                <p className="text-[var(--dim)]">{commercial.onboarding.next_action}</p>
              </>
            ) : (
              "No onboarding plan."
            )}
          </Fact>
        </div>
      ) : null}
    </div>
  );
}

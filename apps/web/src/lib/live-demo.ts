import { api, ApiError } from "@agrayian/sdk";

export const LIVE_API = "/api/v1/live-demo";

export type StepStatus = "waiting" | "running" | "completed" | "needs_approval" | "blocked" | "simulated" | "failed";

export type Evidence = "live" | "local" | "deterministic" | "mock" | "fixture";

export type Tone = "neutral" | "gold" | "mint" | "rose" | "ok" | "blue";

export type ResultLink = { label: string; href: string };

export type Outcome = {
  status: StepStatus;
  service: string;
  evidence: Evidence;
  result: string;
  saved: string;
  links: ResultLink[];
};

export type StepDef<K extends string> = { key: K; title: string; action: string };

export function statusLabel(status: StepStatus): string {
  switch (status) {
    case "waiting":
      return "Waiting";
    case "running":
      return "Running";
    case "completed":
      return "Completed";
    case "needs_approval":
      return "Needs approval";
    case "blocked":
      return "Blocked";
    case "simulated":
      return "Simulated";
    case "failed":
      return "Failed";
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

export function statusTone(status: StepStatus): Tone {
  switch (status) {
    case "waiting":
      return "neutral";
    case "running":
      return "blue";
    case "completed":
      return "ok";
    case "needs_approval":
      return "gold";
    case "blocked":
      return "rose";
    case "simulated":
      return "blue";
    case "failed":
      return "rose";
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

export function evidenceLabel(evidence: Evidence): string {
  switch (evidence) {
    case "live":
      return "Live provider";
    case "local":
      return "Local record";
    case "deterministic":
      return "Deterministic rules";
    case "mock":
      return "Labeled mock";
    case "fixture":
      return "Fixture (test data)";
    default: {
      const unreachable: never = evidence;
      return unreachable;
    }
  }
}

export function evidenceTone(evidence: Evidence): Tone {
  switch (evidence) {
    case "live":
      return "ok";
    case "local":
      return "neutral";
    case "deterministic":
      return "mint";
    case "mock":
      return "gold";
    case "fixture":
      return "gold";
    default: {
      const unreachable: never = evidence;
      return unreachable;
    }
  }
}

/** Steps that finished, with or without a live provider, let the guided run continue. */
export function continues(status: StepStatus): boolean {
  return status === "completed" || status === "simulated";
}

export function waiting(service: string, result: string): Outcome {
  return { status: "waiting", service, evidence: "local", result, saved: "", links: [] };
}

export function errorOutcome(err: unknown, service: string): Outcome {
  const message = err instanceof Error ? err.message : "The request did not complete.";
  if (err instanceof ApiError && err.status === 403) {
    return { status: "blocked", service, evidence: "local", result: `Your role cannot run this step: ${message}`, saved: "Nothing was saved.", links: [] };
  }
  if (err instanceof ApiError && (err.status === 409 || err.status === 404 || err.status === 422)) {
    return { status: "blocked", service, evidence: "local", result: message, saved: "Nothing was saved.", links: [] };
  }
  return { status: "failed", service, evidence: "local", result: message, saved: "Nothing was saved.", links: [] };
}

export async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await api<T>(path, init);
  return response.data as T;
}

export function live<T>(path: string, init: RequestInit = {}): Promise<T> {
  return call<T>(`${LIVE_API}${path}`, init);
}

export function post(body: unknown = {}): RequestInit {
  return { method: "POST", body: JSON.stringify(body) };
}

export function formToken(url: string): string {
  const parts = url.split("?")[0]?.split("/").filter(Boolean) ?? [];
  return parts[parts.length - 1] ?? "";
}

export function priceText(listPrice: string, currency: string): string {
  const amount = Number(listPrice);
  if (!Number.isFinite(amount) || amount <= 0) return "No list price set. Priced on the quotation.";
  return `${currency} ${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export type SalesContext = {
  icp: null | {
    id: string;
    name: string;
    industries: string[];
    geographies: string[];
    personas: string[];
    seniorities: string[];
    min_employees: number | null;
    max_employees: number | null;
  };
  plan: null | { id: string; status: string; channel: string; audience: string; next_action: string; blocker: string };
  product: null | { id: string; sku: string; name: string; list_price: string; currency: string };
  blocker: string;
};

export type ProviderHealth = { provider: string; is_mock: boolean; connected: boolean; reason: string };

export type Prospect = { lead_id: string; name: string; outcome: string; provider_ref: string; next_action: string; explanation: string };

export type DiscoveryRun = {
  created: number;
  skipped: Record<string, number>;
  lead_ids: string[];
  prospects: Prospect[];
  provider: string;
  is_mock: boolean;
  connected: boolean;
  reason: string;
  failure_class: string;
  candidate_count: number;
  icp_name: string;
  next_action: string;
  configured_provider: ProviderHealth;
};

export type ScoreFactor = { key: string; label: string; points: number; max: number };

export type JourneyScore = { total: number; factors: ScoreFactor[]; reasons: string[]; version: string; confidence: number; created_at: string | null };

export type Assessment = {
  lead_id: string;
  coverage_known: number;
  coverage_required: number;
  confidence: string;
  response_eligible: boolean;
  outbound_eligible: boolean;
  meeting_eligible: boolean;
  sales_qualified: boolean;
  not_a_fit: boolean;
  next_action: string;
  rules_version: string;
};

export type Approval = {
  id: string;
  action_type: string;
  title: string;
  status: string;
  decision_note: string;
  subject: string;
  message: string;
  generation: string;
  why: string;
  evidence: string;
  next_action: string;
  payload_json: string;
};

export type JourneyMessage = {
  id: string;
  direction: string;
  from_addr: string;
  to_addrs: string;
  subject: string;
  body_text: string;
  provider: string;
  provider_message_id: string;
  provider_thread_id: string;
  status: string;
  sent_at: string | null;
  received_at: string | null;
  approval_id: string;
  last_error: string;
  classification: string;
  intelligence: {
    category?: string;
    confidence?: number;
    summary?: string;
    suggested_reply?: string;
    meeting_requested?: boolean;
    needs_human?: boolean;
    provider?: string;
    is_mock?: boolean;
    error?: string;
  };
  created_at: string | null;
};

export type LeadJourney = {
  lead: {
    id: string;
    name: string;
    email: string;
    company_name: string;
    title: string;
    source: string;
    status: string;
    consent_email: boolean;
    opt_out: boolean;
    discovery_provider: string;
    account_id: string;
  };
  score: JourneyScore | null;
  state: null | { state: string; last_action: string; next_action: string; blocked_reason: string; paused: boolean };
  approvals: Approval[];
  messages: JourneyMessage[];
  actions: { action_type: string; provider: string; provider_mode: string; status: string; external_id: string; last_error: string }[];
  meetings: { id: string; title: string; status: string; provider: string; is_mock: boolean; start_at: string | null; blocker: string }[];
  recommendations: { kind: string; title: string; body: string; status: string; created_at: string | null }[];
};

export type ReadinessCheck = { key: string; label: string; ok: boolean; detail: string; blocking: boolean };

export type EmailReadiness = {
  ready: boolean;
  mode: string;
  mailbox: string;
  recipient: string;
  redirect_uri: string;
  checks: ReadinessCheck[];
  blockers: string[];
};

export type MailboxVerify = { status: string; mailbox: string; detail: string; redirect_uri_accepted: boolean | null };

export type MailboxSync = { status: string; provider: string; is_mock: boolean; imported: number; detail: string };

export type Research = {
  brief: string;
  provider: string;
  is_mock: boolean;
  confidence?: number | string;
  sources?: string[];
  account?: { name?: string; domain?: string; industry?: string; hq_country?: string; employee_count?: number | null };
};

export type CommercialRecord = {
  quote: null | { id: string; status: string; offer_label: string; currency: string; subtotal: string; discount_pct: number; tax_pct: number; total: string; accepted_at: string | null; fixture: boolean };
  acceptance: null | { source: string; relationship: string; evidence: string; review_state: string; accepted_at: string | null; fixture: boolean };
  opportunity: null | { id: string; name: string; stage: string; amount: string };
  purchase: { id: string; status: string; currency: string; amount: string; evidence_note: string; decided_at: string | null };
  customer: null | { id: string; status: string };
  onboarding: null | { id: string; status: string; objective: string; next_action: string; blocker: string; milestones: Record<string, number> };
  payment: string;
};

export type DograhConfig = { ready: boolean; reason: string; voice_widget_src: string; chat_widget_src: string };

export type Conversation = { id: string; channel: string; status: string; provider: string; is_mock: boolean; summary: string; call_status: string; created_at: string };

export type PublicForm = { id: string; name: string; status: string; url: string };

export type CaptureResult = { capture: { id: string; lead_id: string | null; status: string }; lead: null | { id: string; email: string; account_id: string | null } };

export type Campaign = {
  id: string;
  name: string;
  channel: string;
  status: string;
  objective: string;
  budget: string;
  spent: string;
  provider: string;
  audience: string;
  geography: string;
  activated: boolean;
  live_execution_ready: boolean;
  live_execution_note: string;
  assembly_status: string;
  assembly_blocker: string;
  creative_status: string;
  ad_status: string;
  offer_label: string;
  enquiries: { capture_id: string; lead_id: string; status: string; first_touch: boolean }[];
};

export function latest<T>(rows: T[], match: (row: T) => boolean): T | undefined {
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index];
    if (row !== undefined && match(row)) return row;
  }
  return undefined;
}

/** The first email the test lead receives is the acknowledgement or an approved email.send draft. */
export function firstDraft(journey: LeadJourney): Approval | undefined {
  return latest(journey.approvals, (row) => row.action_type === "email.acknowledge") ?? journey.approvals.find((row) => row.action_type === "email.send");
}

export function sentMessage(journey: LeadJourney): JourneyMessage | undefined {
  return latest(journey.messages, (row) => row.direction === "outbound" && row.status.toUpperCase() === "SENT");
}

export function inboundMessage(journey: LeadJourney): JourneyMessage | undefined {
  return latest(journey.messages, (row) => row.direction === "inbound");
}

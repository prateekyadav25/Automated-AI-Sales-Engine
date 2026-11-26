import { ApiError } from "@agrayian/sdk";
import { describe, expect, it } from "vitest";
import {
  continues,
  errorOutcome,
  evidenceLabel,
  firstDraft,
  formToken,
  priceText,
  sentMessage,
  statusLabel,
  type Approval,
  type JourneyMessage,
  type LeadJourney,
  type StepStatus,
} from "./live-demo";

const STATUSES: StepStatus[] = ["waiting", "running", "completed", "needs_approval", "blocked", "simulated", "failed"];

function approval(action_type: string, id: string): Approval {
  return { id, action_type, title: id, status: "pending", decision_note: "", subject: "", message: "", generation: "", why: "", evidence: "", next_action: "", payload_json: "{}" };
}

function message(direction: string, status: string, provider = "gmail"): JourneyMessage {
  return {
    id: `${direction}-${status}`,
    direction,
    from_addr: "",
    to_addrs: "",
    subject: "",
    body_text: "",
    provider,
    provider_message_id: "gmail-123",
    provider_thread_id: "",
    status,
    sent_at: null,
    received_at: null,
    approval_id: "",
    last_error: "",
    classification: "",
    intelligence: {},
    created_at: null,
  };
}

function journey(approvals: Approval[], messages: JourneyMessage[]): LeadJourney {
  return {
    lead: { id: "l", name: "", email: "", company_name: "", title: "", source: "", status: "", consent_email: true, opt_out: false, discovery_provider: "", account_id: "" },
    score: null,
    state: null,
    approvals,
    messages,
    actions: [],
    meetings: [],
    recommendations: [],
  };
}

describe("live demo helpers", () => {
  it("labels every step status and only lets finished steps continue", () => {
    expect(STATUSES.map(statusLabel)).toEqual(["Waiting", "Running", "Completed", "Needs approval", "Blocked", "Simulated", "Failed"]);
    expect(STATUSES.filter(continues)).toEqual(["completed", "simulated"]);
  });

  it("names fixture and mock evidence plainly", () => {
    expect(evidenceLabel("fixture")).toBe("Fixture (test data)");
    expect(evidenceLabel("mock")).toBe("Labeled mock");
  });

  it("reports a permission refusal as blocked and an outage as failed", () => {
    expect(errorOutcome(new ApiError(403, "Missing permission"), "Gmail").status).toBe("blocked");
    expect(errorOutcome(new ApiError(409, "Live provider connected"), "Discovery").status).toBe("blocked");
    expect(errorOutcome(new Error("Network down"), "Gmail").status).toBe("failed");
  });

  it("reads the token from a public form address", () => {
    expect(formToken("http://localhost:3040/capture/abc_123")).toBe("abc_123");
    expect(formToken("http://localhost:3040/capture/abc_123?x=1")).toBe("abc_123");
  });

  it("does not show a zero list price as a price", () => {
    expect(priceText("0.00", "INR")).toBe("No list price set. Priced on the quotation.");
    expect(priceText("150000.00", "INR")).toBe("INR 1,50,000");
  });

  it("finds the first email and only counts a sent outbound message as sent", () => {
    const record = journey([approval("email.send", "send"), approval("email.acknowledge", "ack")], [message("outbound", "FAILED"), message("inbound", "RECEIVED")]);
    expect(firstDraft(record)?.id).toBe("ack");
    expect(sentMessage(record)).toBeUndefined();
    expect(sentMessage(journey([], [message("outbound", "SENT")]))?.provider_message_id).toBe("gmail-123");
  });
});

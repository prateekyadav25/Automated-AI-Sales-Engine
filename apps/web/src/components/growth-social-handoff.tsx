"use client";

import { Notice } from "@/components/ds";
import { ErrorState } from "@/components/states";
import { Button, CheckField } from "@/components/ui";
import { growth, send, type Creative, type SocialHandoffPost } from "@/lib/growth";
import { ApiError } from "@agrayian/sdk";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

function failure(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

type HandoffResult = {
  posts: SocialHandoffPost[];
  skipped: { channel: string; reason: string }[];
  format_note?: string;
  social_path: string;
};

const CHANNELS = [
  { id: "facebook", label: "Facebook" },
  { id: "instagram", label: "Instagram" },
  { id: "linkedin", label: "LinkedIn" },
] as const;

export function SocialHandoffPanel({ creative, onDone }: { creative: Creative; onDone?: () => void }) {
  const [channels, setChannels] = useState<string[]>(["facebook", "instagram"]);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<HandoffResult | null>(null);
  const handoff = useMutation({
    mutationFn: () =>
      growth<HandoffResult>(
        `/creatives/${creative.id}/post-via-social`,
        send({ channels, confirm_live: confirm, note: "Posted from Social Growth studio via the older Social Posts path." }),
      ),
    onSuccess: (data) => {
      setResult(data);
      onDone?.();
    },
  });

  function toggle(id: string) {
    setChannels((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  if (creative.status !== "approved" || creative.quality_state !== "passed") return null;

  const prior = creative.social_handoffs?.[0];

  return (
    <div className="space-y-3 rounded-md border border-[var(--line)] p-3">
      <div>
        <p className="text-sm font-medium text-navy">Post via live Social</p>
        <p className="text-xs text-[var(--muted)]">
          Social Growth stays publish-disabled. This sends the approved caption and image through the older Social Posts path (`META_POSTING_MODE` / `LINKEDIN_POSTING_MODE`) so the result appears on{" "}
          <Link className="text-brand" href="/social">
            /social
          </Link>
          . Reels post the cover image; carousels post the first slide. LinkedIn is skipped when the media URL is only local.
        </p>
      </div>
      {prior ? (
        <Notice
          kind="good"
          title="Already handed off"
          body={prior.posts.map((post) => `${post.channel}: ${post.status}${post.permalink ? ` · ${post.permalink}` : post.error ? ` · ${post.error}` : ""}`).join(" · ") || prior.title}
        />
      ) : null}
      <div className="flex flex-wrap gap-3">
        {CHANNELS.map((channel) => (
          <CheckField key={channel.id} label={channel.label} checked={channels.includes(channel.id)} onChange={() => toggle(channel.id)} />
        ))}
      </div>
      <CheckField
        label="I own these pages and approve one live Social Posts publish for the selected channels."
        checked={confirm}
        onChange={(event) => setConfirm(event.target.checked)}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!confirm || channels.length === 0 || handoff.isPending} onClick={() => handoff.mutate()}>
          {handoff.isPending ? "Posting…" : "Post via live Social"}
        </Button>
        <Link className="inline-flex items-center text-sm text-brand" href="/social">
          Open Social
        </Link>
      </div>
      {handoff.isError ? <ErrorState message={failure(handoff.error, "The live Social handoff did not complete.")} /> : null}
      {result ? (
        <div className="space-y-2 text-sm">
          {result.format_note ? <p className="text-xs text-[var(--amber)]">{result.format_note}</p> : null}
          <ul className="space-y-1">
            {result.posts.map((post) => (
              <li key={post.id}>
                {post.channel}: {post.status}
                {post.permalink ? (
                  <>
                    {" · "}
                    <a className="text-brand" href={post.permalink} target="_blank" rel="noreferrer">
                      permalink
                    </a>
                  </>
                ) : null}
                {post.error ? ` · ${post.error}` : null}
              </li>
            ))}
          </ul>
          {result.skipped.length ? (
            <ul className="space-y-1 text-xs text-[var(--muted)]">
              {result.skipped.map((row) => (
                <li key={row.channel}>
                  Skipped {row.channel}: {row.reason}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { responseError } from "@/lib/client-error";

type PublishedGig = { id: string; title: string };

export function MessageArtistForm({
  artistId,
  artistName,
  artistActive,
  publishedGigs,
  onStarted,
  onCancel,
}: {
  artistId: string;
  artistName: string;
  artistActive: boolean;
  publishedGigs: PublishedGig[];
  onStarted: (conversationId: string) => void;
  onCancel: () => void;
}) {
  const [gigId, setGigId] = useState(publishedGigs[0]?.id ?? "");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const canSend = artistActive && publishedGigs.length > 0 && Boolean(gigId) && body.trim().length > 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;

    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ artistId, gigId, body: body.trim() }),
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to start the conversation."));
        return;
      }
      const data = (await res.json()) as { conversationId: string };
      onStarted(data.conversationId);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div>
      <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">New message</p>
      <h2 className="mt-xs font-display text-title-md uppercase">{artistName}</h2>

      {!artistActive ? (
        <div className="mt-lg border border-line bg-paper-soft p-md">
          <p className="text-body-sm font-bold uppercase">Artist chat is unavailable</p>
          <p className="mt-xs text-body-sm text-ink-muted">
            This artist has not enabled marketplace access yet. Messaging opens when their artist profile
            is active for freelance work.
          </p>
        </div>
      ) : publishedGigs.length === 0 ? (
        <div className="mt-lg border border-line bg-paper-soft p-md">
          <p className="text-body-sm font-bold uppercase">Publish a gig first</p>
          <p className="mt-xs text-body-sm text-ink-muted">
            Organizer chat unlocks after you publish and pay for a gig. Then you can send artists a
            message with the gig context attached.
          </p>
          <Link
            href="/organizer/gigs"
            className="mt-md inline-block border border-accent bg-accent px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-paper"
          >
            Go to gigs
          </Link>
        </div>
      ) : (
        <form className="mt-lg space-y-md" onSubmit={handleSubmit}>
          <label className="block">
            <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Gig</span>
            <select
              className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
              value={gigId}
              onChange={(event) => setGigId(event.target.value)}
            >
              {publishedGigs.map((gig) => (
                <option key={gig.id} value={gig.id}>
                  {gig.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Message</span>
            <textarea
              className="mt-xs min-h-32 w-full border border-line bg-paper px-md py-sm text-body-sm"
              placeholder="Tell the artist about the gig, dates, and what you need."
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={2000}
              required
            />
          </label>
          {error ? <p className="text-body-sm text-accent">{error}</p> : null}
          <div className="flex items-center justify-end gap-sm">
            <button
              type="button"
              onClick={onCancel}
              className="border border-line px-md py-sm font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted hover:border-accent hover:text-accent"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending || !canSend}
              className="border border-accent bg-accent px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-paper disabled:opacity-60"
            >
              {sending ? "Starting..." : "Start chat"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

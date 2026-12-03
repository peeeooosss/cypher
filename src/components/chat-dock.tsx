"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { MessagesPanel } from "@/components/messages-panel";
import { MessageArtistForm } from "@/components/message-artist-form";
import {
  OPEN_CHAT_EVENT,
  type ChatComposeTarget,
  type ChatOpenDetail,
} from "@/lib/chat-events";

type ChatStatus = {
  authenticated: true;
  role: "ORGANIZER" | "ARTIST";
  enabled: boolean;
  unread: number;
  lockedTitle: string;
  lockedMessage: string;
  lockedHref: string;
  lockedCtaLabel: string;
};

export function ChatDock() {
  const { data: session, status: sessionStatus } = useSession();
  const role = session?.user?.role;

  const [chatStatus, setChatStatus] = useState<ChatStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [compose, setCompose] = useState<ChatComposeTarget | null>(null);
  const [initialConversationId, setInitialConversationId] = useState<string | null>(null);
  const [panelKey, setPanelKey] = useState(0);

  useEffect(() => {
    if (sessionStatus !== "authenticated" || (role !== "ORGANIZER" && role !== "ARTIST")) {
      return;
    }

    let cancelled = false;

    async function poll() {
      try {
        const res = await fetch("/api/chat/status", { cache: "no-store" });
        if (cancelled) return;
        if (!res.ok) {
          setChatStatus(null);
          return;
        }
        setChatStatus((await res.json()) as ChatStatus);
      } catch {
        if (!cancelled) setChatStatus(null);
      }
    }

    void poll();
    const interval = window.setInterval(() => void poll(), 15000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [role, sessionStatus]);

  useEffect(() => {
    function handleOpen(event: Event) {
      const detail = (event as CustomEvent<ChatOpenDetail>).detail;
      setOpen(true);
      if (detail?.compose) {
        setCompose(detail.compose);
        setInitialConversationId(null);
        setPanelKey((value) => value + 1);
        return;
      }
      setCompose(null);
      setInitialConversationId(detail?.conversationId ?? null);
      setPanelKey((value) => value + 1);
    }

    window.addEventListener(OPEN_CHAT_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, handleOpen);
  }, []);

  useEffect(() => {
    if (!open) return;

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open]);

  if (sessionStatus !== "authenticated" || (role !== "ORGANIZER" && role !== "ARTIST")) {
    return null;
  }

  const unread = chatStatus?.unread ?? 0;

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {unread > 0 ? `${unread} unread ${unread === 1 ? "message" : "messages"}` : "No unread messages"}
      </p>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={unread > 0 ? `Open messages, ${unread} unread` : "Open messages"}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full border border-accent bg-accent text-paper shadow-2xl transition-transform hover:scale-105 md:bottom-6 md:right-6"
        >
          <svg aria-hidden className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 10.5h8m-8 4h5m-8.4 4.5 1.9-3.1A8.25 8.25 0 1 1 20.25 12a8.2 8.2 0 0 1-1.1 4.1l.8 4.05-4.2-1.65H12a8.25 8.25 0 0 1-8.25-8.25c0-1.3.3-2.52.83-3.61" />
          </svg>
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-paper bg-paper px-xs font-mono text-[0.65rem] font-bold text-accent">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
          {unread > 0 ? (
            <span className="absolute inset-0 animate-ping rounded-full border border-accent/60" aria-hidden />
          ) : null}
        </button>
      ) : null}

      {open ? (
        <div
          className="fixed inset-0 z-[70] flex justify-end bg-black/50 backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={compose ? "New message" : "Messages"}
            onClick={(event) => event.stopPropagation()}
            className={`flex h-dvh w-full flex-col border-line bg-paper shadow-2xl md:border-l ${
              expanded ? "max-w-none" : "max-w-2xl"
            }`}
          >
            <div className="flex items-center justify-between gap-sm border-b border-line px-md py-sm">
              <div className="flex items-center gap-sm">
                <p className="font-display text-title-md uppercase">
                  {compose ? "New message" : "Messages"}
                </p>
                {!compose && unread > 0 ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-xs font-mono text-[0.65rem] font-bold text-paper">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={() => setExpanded((value) => !value)}
                  className="border border-line px-sm py-xs font-mono text-[0.65rem] uppercase text-ink-muted hover:border-accent hover:text-accent"
                >
                  {expanded ? "Side view" : "Full screen"}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close messages"
                  className="border border-line px-sm py-xs font-mono text-[0.65rem] uppercase text-ink-muted hover:border-accent hover:text-accent"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-md">
              {compose ? (
                <MessageArtistForm
                  key={compose.artistId}
                  artistId={compose.artistId}
                  artistName={compose.artistName}
                  artistActive={compose.artistActive}
                  publishedGigs={compose.publishedGigs}
                  onCancel={() => setCompose(null)}
                  onStarted={(conversationId) => {
                    setCompose(null);
                    setInitialConversationId(conversationId);
                    setPanelKey((value) => value + 1);
                  }}
                />
              ) : chatStatus ? (
                <MessagesPanel
                  key={`${chatStatus.role}-${panelKey}`}
                  role={chatStatus.role}
                  enabled={chatStatus.enabled}
                  lockedTitle={chatStatus.lockedTitle}
                  lockedMessage={chatStatus.lockedMessage}
                  lockedHref={chatStatus.lockedHref}
                  lockedCtaLabel={chatStatus.lockedCtaLabel}
                  initialConversationId={initialConversationId}
                  onUnreadChange={(count) =>
                    setChatStatus((previous) => (previous ? { ...previous, unread: count } : previous))
                  }
                />
              ) : (
                <p className="text-body-sm text-ink-muted">Loading messages...</p>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}

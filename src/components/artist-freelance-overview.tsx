import Link from "next/link";
import { MessagesPanel } from "@/components/messages-panel";
import type { ArtistGigSummary, CurrencyTotal } from "@/lib/gig-earnings";

function formatMoney({ amount, currency }: CurrencyTotal) {
  if (currency === "INR") return `₹${amount.toLocaleString("en-IN")}`;
  return `${currency} ${amount.toLocaleString("en-IN")}`;
}

function MoneyValue({ totals }: { totals: CurrencyTotal[] }) {
  if (totals.length === 0) return <>₹0</>;
  return (
    <>
      {totals.map((total, index) => (
        <span key={total.currency} className={index > 0 ? "block text-title-sm" : undefined}>
          {formatMoney(total)}
        </span>
      ))}
    </>
  );
}

export function ArtistFreelanceOverview({
  summary,
  unreadMessages,
  chatEnabled,
  marketplaceActive,
}: {
  summary: ArtistGigSummary;
  unreadMessages: number;
  chatEnabled: boolean;
  marketplaceActive: boolean;
}) {
  return (
    <section className="mt-section border border-line bg-paper-soft p-lg" id="freelance-work">
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div>
          <p className="font-mono text-body-sm uppercase tracking-[0.18em] text-accent">Freelance work</p>
          <h2 className="mt-sm font-display text-title-lg uppercase">Earnings and messages</h2>
          <p className="mt-xs max-w-2xl text-body-sm text-ink-muted">
            Track organizer-confirmed gig payments, completed work, and conversations in one place.
          </p>
        </div>
        <Link
          href="/artist/marketplace"
          className="border border-accent px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-accent transition-colors hover:bg-accent hover:text-paper"
        >
          Open marketplace
        </Link>
      </div>

      <div className="mt-lg grid gap-md sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-line bg-paper p-md">
          <p className="font-display text-title-md text-accent">
            <MoneyValue totals={summary.paidEarnings} />
          </p>
          <p className="mt-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
            Paid earnings
          </p>
          <p className="mt-xs text-[0.7rem] text-ink-muted">Organizer-confirmed</p>
        </div>
        <div className="border border-line bg-paper p-md">
          <p className="font-display text-title-md text-accent">
            <MoneyValue totals={summary.awaitingConfirmation} />
          </p>
          <p className="mt-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
            Awaiting confirmation
          </p>
          <p className="mt-xs text-[0.7rem] text-ink-muted">Reported as paid</p>
        </div>
        <div className="border border-line bg-paper p-md">
          <p className="font-display text-title-md">{summary.completedCount}</p>
          <p className="mt-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
            Gigs completed
          </p>
          <p className="mt-xs text-[0.7rem] text-ink-muted">Total work done</p>
        </div>
        <div className="border border-line bg-paper p-md">
          <p className="font-display text-title-md">{summary.activeCount}</p>
          <p className="mt-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
            Active gigs
          </p>
          <p className="mt-xs text-[0.7rem] text-ink-muted">In progress</p>
        </div>
      </div>

      {summary.unpaidCompleted.length > 0 || summary.unknownAmountCount > 0 ? (
        <div className="mt-md space-y-xs border border-line bg-paper p-md text-body-sm text-ink-muted">
          {summary.unpaidCompleted.length > 0 ? (
            <p>
              Unpaid completed work:{" "}
              <span className="font-mono text-accent">
                {summary.unpaidCompleted.map((total) => formatMoney(total)).join(" + ")}
              </span>
            </p>
          ) : null}
          {summary.unknownAmountCount > 0 ? (
            <p>
              {summary.unknownAmountCount} {summary.unknownAmountCount === 1 ? "agreement has" : "agreements have"} no
              recorded amount yet.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-section" id="messages">
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <div>
            <p className="font-mono text-body-sm uppercase tracking-[0.18em] text-ink-muted">Messages</p>
            <p className="mt-xs text-body-sm text-ink-muted">
              Message organizers about active gigs. Existing unlocked conversations stay available.
            </p>
          </div>
          {unreadMessages > 0 ? (
            <span className="border border-accent bg-accent px-sm py-xs font-mono text-[0.65rem] font-bold uppercase tracking-[0.1em] text-paper">
              {unreadMessages} unread
            </span>
          ) : null}
        </div>
        {!marketplaceActive && chatEnabled ? (
          <div className="mt-md border border-accent/40 bg-accent/5 p-md text-body-sm text-ink-muted">
            Marketplace access is inactive, so new chats are paused. Your existing unlocked
            conversations are still available.
          </div>
        ) : null}
        <div className="mt-md">
          <MessagesPanel
            role="ARTIST"
            enabled={chatEnabled}
            lockedTitle="Chatbox locked"
            lockedMessage="Enable marketplace access for 3 months to message organizers and receive gig chats."
            lockedHref="/artist/gig-bill"
            lockedCtaLabel="Enable marketplace"
          />
        </div>
      </div>
    </section>
  );
}

import { CategoryForm, EventForm } from "@/components/event-form";
import { OrganizerProfileForm } from "@/components/organizer-profile-form";
import { SignOutButton } from "@/components/sign-out-button";
import { UpiForm } from "@/components/upi-form";
import { ChangePasswordForm } from "@/components/change-password-form";
import { requireRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { getOrganizerChatAccess } from "@/lib/chat-access";
import { MessagesPanel } from "@/components/messages-panel";
import Link from "next/link";
import { formatLabel } from "@/lib/event-types";

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ conversation?: string }> };

export default async function OrganizerPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const user = await requireRole("ORGANIZER");
  const currentUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      upiId: true,
      whatsappNumber: true,
      studioName: true,
      studioLogoUrl: true,
      studioFoundedAt: true,
      bio: true,
    },
  });
  const [events, chatAccess, unreadMessages] = await Promise.all([
    prisma.event.findMany({
      where: { organizerId: user.id },
      include: {
        categories: { include: { _count: { select: { registrations: true } } } },
      },
      orderBy: { startsAt: "asc" },
    }),
    getOrganizerChatAccess(user.id),
    prisma.message.count({
      where: {
        conversation: { organizerId: user.id },
        senderId: { not: user.id },
        readAt: null,
      },
    }),
  ]);

  return (
    <main className="min-h-screen bg-paper px-md py-section md:px-xl">
      <p className="font-mono text-body-sm uppercase tracking-[0.18em] text-accent">Organizer console</p>
      <div className="mt-lg flex flex-wrap items-end justify-between gap-md">
        <div>
          <h1 className="font-display text-display-lg uppercase">Build the next floor.</h1>
          <p className="mt-sm text-body-sm text-ink-muted">Signed in as {user.email ?? user.phone}</p>
        </div>
        <SignOutButton />
      </div>

      <div className="mt-section grid gap-md sm:grid-cols-2">
        <Link
          href="/organizer/gigs"
          className="group border border-line bg-paper-soft p-lg transition-colors hover:border-accent"
        >
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Hire talent</p>
          <h2 className="mt-sm font-display text-title-md uppercase group-hover:text-accent">
            Freelance work
          </h2>
          <p className="mt-sm text-body-sm text-ink-muted">
            Post gigs for dancers, DJs, MCs, guitarists and more. Review applications and accept.
          </p>
        </Link>
      </div>

      <section className="mt-section" id="messages">
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <div>
            <p className="font-mono text-body-sm uppercase tracking-[0.18em] text-ink-muted">Messages</p>
            <p className="mt-xs text-body-sm text-ink-muted">
              Chat with artists about published gigs or continue an accepted offer.
            </p>
          </div>
          {unreadMessages > 0 ? (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-accent px-xs font-mono text-[0.65rem] font-bold uppercase text-paper">
              {unreadMessages} unread
            </span>
          ) : null}
        </div>
        <div className="mt-lg">
          <MessagesPanel
            key={params.conversation ?? "organizer-chat"}
            role="ORGANIZER"
            enabled={chatAccess.enabled}
            lockedTitle="Chatbox locked"
            lockedMessage="Publish and pay for a gig to message artists. Once a gig is live, your chatbox and artist message buttons unlock."
            lockedHref="/organizer/gigs"
            lockedCtaLabel="Publish a gig"
            initialConversationId={params.conversation ?? null}
          />
        </div>
      </section>

      <div className="mt-section">
        <p className="font-mono text-body-sm uppercase tracking-[0.18em] text-ink-muted">Studio profile</p>
        <div className="mt-lg">
          <OrganizerProfileForm
            initialProfile={{
              studioName: currentUser?.studioName ?? null,
              studioFoundedAt: currentUser?.studioFoundedAt ?? null,
              studioLogoUrl: currentUser?.studioLogoUrl ?? null,
              bio: currentUser?.bio ?? null,
            }}
          />
        </div>
      </div>

      <div className="mt-section">
        <div className="mt-lg">
          <UpiForm currentUpiId={currentUser?.upiId ?? null} currentWhatsappNumber={currentUser?.whatsappNumber ?? null} />
        </div>
      </div>

      <ChangePasswordForm />

      <div className="mt-section">
        <EventForm />
      </div>

      <section className="mt-section">
        <p className="font-mono text-body-sm uppercase tracking-[0.18em] text-ink-muted">Your events</p>
        <div className="mt-lg grid gap-md lg:grid-cols-2">
          {events.length === 0 ? <p className="border border-line p-lg text-ink-muted">No events yet.</p> : null}
          {events.map((event) => (
            <article className="border border-line p-lg" key={event.id}>
              <div className="flex items-start justify-between gap-md">
                <div>
                  <h2 className="font-display text-title-md uppercase">{event.title}</h2>
                  <p className="mt-xs text-body-sm text-ink-muted">{event.startsAt.toLocaleString()} / {event.status}</p>
                </div>
                <span className="font-mono text-[0.65rem] text-accent">{event.slug}</span>
              </div>
              <div className="mt-lg border-t border-line pt-md">
                <p className="font-mono text-[0.7rem] uppercase text-ink-muted">Categories</p>
                <ul className="mt-sm space-y-xs text-body-sm">
                  {event.categories.map((category) => (
                    <li className="flex justify-between" key={category.id}>
                       <span>{category.name} <span className="font-mono text-[0.65rem] uppercase text-accent">· {formatLabel(category.format)}</span></span>
                      <span className="text-ink-muted">{category._count.registrations} registered</span>
                    </li>
                  ))}
                </ul>
                <CategoryForm eventId={event.id} eventType={event.eventType} />
              </div>
              <a className="mt-md block border border-accent px-md py-sm text-center text-body-sm font-bold uppercase text-accent hover:bg-accent hover:text-paper" href={`/organizer/${event.id}`}>
                Manage event
              </a>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

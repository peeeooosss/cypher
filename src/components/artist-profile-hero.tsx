"use client";

import Link from "next/link";
import { OPEN_CHAT_EVENT, type ChatOpenDetail } from "@/lib/chat-events";

type MessageAccess = {
  artistActive: boolean;
  publishedGigs: { id: string; title: string }[];
};

interface ArtistProfileHeroProps {
  artist: {
    id: string;
    name: string | null;
    username: string | null;
    avatarUrl: string | null;
    coverUrl: string | null;
    style: string | null;
    crew: string | null;
    city: string | null;
    country: string | null;
    experience: string | null;
    keywords: string | null;
    bio: string | null;
    isProfilePublic: boolean;
  };
  isOwnProfile: boolean;
  messageAccess: MessageAccess | null;
  stats: { battles: number; wins: number; achievements: number; joined: Date | null };
}

export function ArtistProfileHero({ artist, isOwnProfile, messageAccess, stats }: ArtistProfileHeroProps) {
  const winRate = stats.battles > 0 ? Math.round((stats.wins / stats.battles) * 100) : 0;
  const statItems = [
    { label: "Battles", value: stats.battles },
    { label: "Wins", value: stats.wins },
    { label: "Win rate", value: winRate },
    { label: "Achievements", value: stats.achievements },
  ].filter((item) => item.value > 0);
  const joinedLabel = stats.joined
    ? new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date(stats.joined))
    : null;

  return (
    <section className="relative">
      {artist.coverUrl && (
        <div className="relative h-48 overflow-hidden border-b border-line sm:h-60 md:h-72 lg:h-80">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={artist.coverUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
      )}

      <div className={`mx-auto max-w-7xl px-md md:px-xl ${artist.coverUrl ? "py-lg md:py-xl" : "py-section"}`}>
        <div className="flex flex-col gap-lg">
          <div className="flex flex-col gap-md sm:gap-lg lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-col gap-md sm:flex-row sm:items-start sm:gap-lg">
              <div className="shrink-0">
                {artist.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={artist.avatarUrl}
                    alt={`${artist.name ?? "Artist"} profile picture`}
                    className="h-28 w-28 rounded-2xl border border-line bg-paper-soft object-cover shadow-card sm:h-32 sm:w-32 md:h-36 md:w-36"
                  />
                ) : (
                  <div className="flex h-28 w-28 items-center justify-center rounded-2xl border border-line bg-paper-soft font-display text-4xl uppercase text-ink-muted shadow-card sm:h-32 sm:w-32 sm:text-5xl md:h-36 md:w-36">
                    {artist.name?.charAt(0) ?? "?"}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-body-sm uppercase tracking-[0.18em] text-accent">Artist profile</p>
                <h1 className="mt-xs font-display text-display-md uppercase leading-none sm:text-display-lg md:text-display-xl">
                  {artist.name ?? "Unnamed artist"}
                </h1>
                {artist.username ? (
                  <p className="mt-sm font-mono text-body-sm text-ink-muted">
                    @{artist.username}
                    {artist.isProfilePublic ? <span className="ml-sm text-accent">Public portfolio</span> : null}
                  </p>
                ) : null}
                <div className="mt-md flex flex-wrap items-center gap-x-md gap-y-2 text-body-sm text-ink-muted md:gap-x-lg">
                  {artist.style && (
                    <span className="flex items-center gap-1">
                      <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
                      </svg>
                      {artist.style}
                    </span>
                  )}
                  {artist.crew && (
                    <span className="flex items-center gap-1">
                      <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a4 4 0 0 0-3-3.87M9 20H4v-2a4 4 0 0 1 3-3.87m6-1.13a4 4 0 1 0-4-4m4 4a4 4 0 0 0 4-4m-4 4h2.5a4 4 0 0 0 4-4M9 6.5a4 4 0 1 1-4 4" />
                      </svg>
                      {artist.crew}
                    </span>
                  )}
                  {(artist.city || artist.country) && (
                    <span className="flex items-center gap-1">
                      <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
                      </svg>
                      {[artist.city, artist.country].filter(Boolean).join(", ")}
                    </span>
                  )}
                  {artist.experience && (
                    <span className="flex items-center gap-1">
                      <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                      </svg>
                      {artist.experience}
                    </span>
                  )}
                </div>
                {artist.bio && (
                  <p className="mt-md max-w-2xl text-body-sm leading-relaxed text-ink-muted">{artist.bio}</p>
                )}
              </div>
            </div>

            <div className="shrink-0 lg:pt-sm">
              <div className="flex flex-wrap items-stretch gap-3">
                {isOwnProfile && (
                  <Link
                    href="/artist"
                    className="border border-line px-md py-sm font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink transition-colors hover:border-accent hover:text-accent"
                  >
                    Edit profile
                  </Link>
                )}
                {messageAccess && (
                  <button
                    type="button"
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent<ChatOpenDetail>(OPEN_CHAT_EVENT, {
                          detail: {
                            compose: {
                              artistId: artist.id,
                              artistName: artist.name ?? "this artist",
                              artistActive: messageAccess.artistActive,
                              publishedGigs: messageAccess.publishedGigs,
                            },
                          },
                        }),
                      )
                    }
                    className="border border-accent bg-accent px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-paper transition-opacity hover:opacity-80"
                  >
                    Message
                  </button>
                )}
              </div>
            </div>
          </div>

          {statItems.length > 0 ? (
            <div className="flex flex-wrap gap-lg border-t border-line pt-lg">
              {statItems.map((item) => (
                <div key={item.label} className="min-w-24">
                  <p className="font-display text-title-md text-accent">
                    {item.label === "Win rate" ? `${item.value}%` : item.value}
                  </p>
                  <p className="mt-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
                    {item.label}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          {joinedLabel ? (
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
              On CYPHR since {joinedLabel}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

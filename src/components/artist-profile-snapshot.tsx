import { formatExperience } from "@/lib/format";
import { skillLabel } from "@/lib/skills";

const SOCIAL_LABELS: Record<string, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  soundcloud: "SoundCloud",
  twitter: "X / Twitter",
};

interface ArtistProfileSnapshotProps {
  artist: {
    style: string | null;
    crew: string | null;
    city: string | null;
    country: string | null;
    experience: string | null;
    skills: string[];
    socialHandle: string | null;
    socialLinks: Record<string, string> | null;
    hourlyRate: number | null;
    responseTime: string | null;
  };
  joined: Date | null;
}

export function ArtistProfileSnapshot({ artist, joined }: ArtistProfileSnapshotProps) {
  const location = [artist.city, artist.country].filter(Boolean).join(", ");
  const details = [
    { label: "Style", value: artist.style },
    { label: "Crew", value: artist.crew },
    { label: "Based in", value: location || null },
    { label: "Experience", value: formatExperience(artist.experience) || null },
    {
      label: "On CYPHR since",
      value: joined
        ? new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" }).format(new Date(joined))
        : null,
    },
  ].filter((item): item is { label: string; value: string } => Boolean(item.value));

  const hasAvailability = (artist.hourlyRate != null && artist.hourlyRate > 0) || artist.responseTime;
  const socialEntries = artist.socialLinks
    ? Object.entries(artist.socialLinks).filter(([, url]) => url)
    : [];

  return (
    <aside className="space-y-md self-start lg:sticky lg:top-24">
      {details.length > 0 ? (
        <div className="border border-line bg-paper-soft p-md">
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted">At a glance</p>
          <dl className="mt-md space-y-sm">
            {details.map((item) => (
              <div key={item.label} className="flex items-start justify-between gap-md">
                <dt className="font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
                  {item.label}
                </dt>
                <dd className="text-right text-body-sm text-ink">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      {hasAvailability ? (
        <div className="border border-line bg-paper-soft p-md">
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted">Availability</p>
          <div className="mt-md space-y-sm">
            {artist.hourlyRate != null && artist.hourlyRate > 0 ? (
              <p className="text-body-sm">
                <span className="font-display text-title-md text-accent">₹{artist.hourlyRate}</span>
                <span className="text-ink-muted"> / session</span>
              </p>
            ) : null}
            {artist.responseTime ? (
              <p className="text-body-sm text-ink-muted">Response time: {artist.responseTime}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {artist.skills.length > 0 ? (
        <div className="border border-line bg-paper-soft p-md">
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted">Skills</p>
          <div className="mt-md flex flex-wrap gap-sm">
            {artist.skills.map((skill) => (
              <span
                key={skill}
                className="border border-accent/30 bg-accent/5 px-sm py-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] text-accent"
              >
                {skillLabel(skill)}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {(artist.socialHandle || socialEntries.length > 0) ? (
        <div className="border border-line bg-paper-soft p-md">
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted">Connect</p>
          <div className="mt-md space-y-sm">
            {artist.socialHandle ? (
              <p className="font-mono text-[0.7rem] text-accent">@{artist.socialHandle.replace(/^@/, "")}</p>
            ) : null}
            {socialEntries.map(([key, url]) => (
              <a
                key={key}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="block font-mono text-[0.7rem] text-ink underline-offset-4 hover:text-accent hover:underline"
              >
                {SOCIAL_LABELS[key] ?? key}
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </aside>
  );
}

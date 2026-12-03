"use client";

interface ArtistProfileAboutProps {
  bio: string | null;
  keywords: string | null;
}

export function ArtistProfileAbout({ bio, keywords }: ArtistProfileAboutProps) {
  if (!bio && !keywords) {
    return (
      <div className="border border-line bg-paper-soft p-xl text-center">
        <p className="text-body-sm text-ink-muted">This artist has not added an about section yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-section">
      {bio ? (
        <section>
          <p className="font-mono text-body-sm uppercase tracking-[0.18em] text-ink-muted">About</p>
          <p className="mt-md whitespace-pre-line text-body-sm leading-relaxed text-ink">{bio}</p>
        </section>
      ) : null}

      {keywords ? (
        <section>
          <p className="font-mono text-body-sm uppercase tracking-[0.18em] text-ink-muted">Specialties</p>
          <div className="mt-md flex flex-wrap gap-sm">
            {keywords
              .split(/[,\n]+/)
              .map((keyword) => keyword.trim())
              .filter(Boolean)
              .map((keyword) => (
                <span
                  key={keyword}
                  className="border border-line bg-paper-soft px-sm py-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted"
                >
                  {keyword}
                </span>
              ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

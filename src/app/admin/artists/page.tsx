import Link from "next/link";
import { getAdminArtists, requireAdmin } from "@/lib/admin";
import { AdminDeleteButton } from "@/components/admin-delete-button";
import { AdminAddArtistForm } from "@/components/admin-add-artist-form";

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ q?: string }> };

export default async function AdminArtistsPage({ searchParams }: PageProps) {
  await requireAdmin();
  const { q } = await searchParams;
  const query = q?.trim() ?? "";
  const artists = await getAdminArtists(query);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-md">
        <div>
          <h2 className="font-display text-title-md uppercase">Artists</h2>
          <p className="mt-xs font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted">
            {query ? `${artists.length} result${artists.length === 1 ? "" : "s"} for "${query}"` : `${artists.length} artists`}
          </p>
        </div>
        <form action="/admin/artists" className="flex w-full max-w-xl gap-sm">
          <label className="sr-only" htmlFor="artist-search">Search artists</label>
          <input
            id="artist-search"
            name="q"
            defaultValue={query}
            placeholder="Search name, username, phone, email, city, crew..."
            className="min-w-0 flex-1 border border-line bg-paper px-md py-sm text-body-sm outline-none focus:border-accent"
          />
          <button
            type="submit"
            className="border border-accent bg-accent px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-paper"
          >
            Search
          </button>
          {query ? (
            <Link
              href="/admin/artists"
              className="border border-line px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-ink hover:border-accent hover:text-accent"
            >
              Clear
            </Link>
          ) : null}
        </form>
      </div>
      <div className="mt-lg">
        <AdminAddArtistForm />
      </div>
      {artists.length === 0 ? (
        <p className="mt-md border border-line p-lg text-ink-muted">
          {query ? `No artists match "${query}".` : "No artists yet."}
        </p>
      ) : (
        <div className="mt-md overflow-x-auto">
          <table className="w-full border border-line text-body-sm">
            <thead>
              <tr className="border-b border-line bg-paper-soft text-left">
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">Name</th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">Contact</th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">Profile</th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">Style</th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">Crew</th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">City</th>
                 <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">Entries / teams</th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">Gig work</th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">Status</th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">Actions</th>
              </tr>
            </thead>
            <tbody>
              {artists.map((artist) => {
                const gigWorkActive = artist.gigWorkExpiresAt != null && artist.gigWorkExpiresAt > new Date();
                return (
                  <tr key={artist.id} className="border-b border-line">
                    <td className="px-md py-sm">
                      <div className="flex items-center gap-sm">
                        {artist.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={artist.avatarUrl} alt={artist.name ?? ""} className="h-8 w-8 rounded-full border border-line object-cover" />
                        ) : null}
                        <div>
                          <Link className="font-bold uppercase hover:text-accent" href={`/admin/artists/${artist.id}`}>
                            {artist.name ?? "—"}
                          </Link>
                          {artist.username ? (
                            <p className="font-mono text-[0.65rem] text-ink-muted">@{artist.username}</p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-md py-sm">
                      <p>{artist.email ?? "—"}</p>
                      {artist.phone ? <p className="font-mono text-[0.65rem] text-ink-muted">{artist.phone}</p> : null}
                    </td>
                    <td className="px-md py-sm">
                      {artist.isProfilePublic ? (
                        <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Public</span>
                      ) : (
                        <span className="font-mono text-[0.7rem] uppercase text-accent">Private</span>
                      )}
                    </td>
                    <td className="px-md py-sm">{artist.style ?? "—"}</td>
                    <td className="px-md py-sm">{artist.crew ?? "—"}</td>
                    <td className="px-md py-sm">{artist.city ?? "—"}</td>
                     <td className="px-md py-sm">{artist._count.registrations} / {artist._count.teamMemberships}</td>
                    <td className="px-md py-sm">
                      {artist.gigWorkEnabledAt ? (
                        <span className="font-mono text-[0.7rem] uppercase text-accent">
                          {gigWorkActive ? "Active" : "Expired"}
                        </span>
                      ) : (
                        <span className="font-mono text-[0.7rem] uppercase text-ink-muted">No</span>
                      )}
                    </td>
                    <td className="px-md py-sm">
                      {artist.isSuspended ? (
                        <span className="font-mono text-[0.7rem] uppercase text-accent">Suspended</span>
                      ) : (
                        <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Active</span>
                      )}
                    </td>
                    <td className="px-md py-sm">
                      <AdminDeleteButton userId={artist.id} apiPath="/api/admin/artists" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

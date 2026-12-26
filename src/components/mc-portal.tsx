"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { responseError } from "@/lib/client-error";

type Lane = {
  corner: string;
  registrationId: string | null;
  name: string;
  seed: number | null;
  crew?: string | null;
  style?: string | null;
  musicFileName?: string | null;
  musicFileUrl?: string | null;
};
type PortalMatch = {
  id: string;
  round: number;
  position: number;
  status: string;
  matchSize: number;
  winnerCount: number;
  winnerId: string | null;
  winnerLocked: boolean;
  runnerUpId: string | null;
  lanes: Lane[];
  votes: { red: number; blue: number; green: number };
};
type Phase = {
  id: string;
  order: number;
  type: string;
  label: string | null;
  advanceCount: number | null;
  matchSize: number;
  phaseStatus: string | null;
};
type Participant = {
  id: string;
  name: string;
  memberNames: string[];
  crew: string | null;
  seed: number | null;
  status: string;
  done: boolean;
};
type Category = {
  id: string;
  name: string;
  currentPhaseOrder: number | null;
  rounds: Phase[];
  activePhase: Phase | null;
  participants: Participant[];
  matches: PortalMatch[];
  currentMatch: PortalMatch | null;
  nextMatch: PortalMatch | null;
};
type PortalState = {
  eventTitle: string;
  eventStatus: string;
  eventId: string;
  portal: string;
  label: string;
  role: string;
  categories: Category[];
};

const cornerColor: Record<string, string> = {
  red: "text-accent",
  blue: "text-[#2980FF]",
  green: "text-success",
};

const cornerBorder: Record<string, string> = {
  red: "border-l-accent",
  blue: "border-l-[#2980FF]",
  green: "border-l-success",
};

function matchTone(status: string): "neutral" | "accent" | "success" | "warning" {
  if (status === "LIVE") return "accent";
  if (status === "COMPLETE") return "success";
  if (status === "LOCKED") return "warning";
  return "neutral";
}

function entryTone(status: string): "neutral" | "success" | "warning" {
  if (status === "CONFIRMED") return "success";
  if (status === "WITHDRAWN") return "warning";
  return "neutral";
}

function phaseLineOf(category: Category): string {
  return category.currentPhaseOrder != null
    ? `Phase ${(category.currentPhaseOrder ?? 0) + 1} of ${category.rounds.length}: ${
        category.rounds.find((r) => r.order === category.currentPhaseOrder)?.label ?? "Active"
      }`
    : category.rounds.length > 0 && category.rounds.every((r) => r.phaseStatus === "COMPLETE")
      ? "All phases complete"
      : "Not started";
}

const NO_BATTLE_ROUND = ["CYPHER", "QUALIFIER"];

function NowNextCard({
  label,
  match,
  categoryName,
  phaseLabel,
}: {
  label: "Current" | "Next";
  match: PortalMatch | null;
  categoryName: string;
  phaseLabel: string | null;
}) {
  return (
    <div className="rounded-md border border-line bg-paper p-md">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <p className="font-display text-title-sm uppercase tracking-wide text-accent">{label}</p>
        <span className="font-mono text-[0.65rem] uppercase text-ink-muted">
          {categoryName}
          {phaseLabel ? ` · ${phaseLabel}` : ""}
        </span>
      </div>
      {match ? (
        <>
          <p className="mt-xs font-mono text-[0.65rem] uppercase text-ink-muted">
            Round {match.round} · Match {match.position} · {match.status}
          </p>
          <div className="mt-sm grid gap-sm sm:grid-cols-3">
            {match.lanes.map((lane) => (
              <div
                key={lane.corner}
                className={`rounded-md border border-l-4 border-line px-3 py-3 ${cornerBorder[lane.corner] ?? ""}`}
              >
                <p className={`font-mono text-[0.6rem] uppercase ${cornerColor[lane.corner] ?? ""}`}>
                  {lane.corner}
                  {lane.seed != null ? ` · #${lane.seed}` : ""}
                </p>
                <p className="mt-0.5 break-words font-display text-title-sm uppercase tracking-wide">{lane.name}</p>
                {lane.crew ? (
                  <p className="mt-0.5 break-words text-[0.65rem] uppercase text-ink-muted">{lane.crew}</p>
                ) : null}
                {lane.style ? (
                  <p className="mt-0.5 break-words text-[0.65rem] uppercase text-ink-muted">{lane.style}</p>
                ) : null}
                <p className="mt-1 break-words font-mono text-[0.65rem] uppercase text-ink-muted">
                  Song:{" "}
                  {lane.musicFileName ? (
                    lane.musicFileUrl ? (
                      <a
                        className="text-accent underline"
                        href={lane.musicFileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={lane.musicFileUrl}
                      >
                        {lane.musicFileName}
                      </a>
                    ) : (
                      <span className="text-ink">{lane.musicFileName}</span>
                    )
                  ) : (
                    "No song uploaded"
                  )}
                </p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-sm text-body-sm text-ink-muted">No {label.toLowerCase()} match yet.</p>
      )}
    </div>
  );
}

function CategoryCard({
  category,
  onOpen,
}: {
  category: Category;
  onOpen: () => void;
}) {
  const currentNames = category.currentMatch
    ? category.currentMatch.lanes.map((lane) => lane.name).join(" vs ")
    : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${category.name}`}
      className="rounded-lg border border-line bg-paper-soft p-md text-left transition-colors hover:border-accent sm:p-lg"
    >
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <h2 className="font-display text-title-md uppercase tracking-wide">{category.name}</h2>
        {category.activePhase ? <Badge tone="accent">On now</Badge> : null}
      </div>
      <p className="mt-xs text-body-sm text-ink-muted">{phaseLineOf(category)}</p>
      <p className="mt-sm font-mono text-[0.65rem] uppercase text-ink-muted">
        {category.participants.length} registered · {category.participants.filter((p) => p.done).length} done
      </p>
      <p className="mt-sm break-words text-body-sm">
        {currentNames ? (
          <span className="text-ink">Now: {currentNames}</span>
        ) : (
          <span className="text-ink-muted">No live match</span>
        )}
      </p>
    </button>
  );
}

export function McPortal() {
  const router = useRouter();
  const { toast } = useToast();
  const [state, setState] = useState<PortalState | null>(null);
  const [error, setError] = useState("");
  const [categoryQueries, setCategoryQueries] = useState<Record<string, string>>({});
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [doneBusy, setDoneBusy] = useState<Set<string>>(new Set());

  async function toggleDone(participant: Participant, categoryId: string) {
    const next = !participant.done;
    setDoneBusy((prev) => new Set(prev).add(participant.id));
    setState((prev) =>
      prev
        ? {
            ...prev,
            categories: prev.categories.map((c) =>
              c.id === categoryId
                ? { ...c, participants: c.participants.map((p) => (p.id === participant.id ? { ...p, done: next } : p)) }
                : c,
            ),
          }
        : prev,
    );
    try {
      const res = await fetch("/api/mc/registration-done", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: participant.id, done: next }),
      });
      if (!res.ok) throw new Error("request failed");
    } catch {
      setState((prev) =>
        prev
          ? {
              ...prev,
              categories: prev.categories.map((c) =>
                c.id === categoryId
                  ? { ...c, participants: c.participants.map((p) => (p.id === participant.id ? { ...p, done: participant.done } : p)) }
                  : c,
              ),
            }
          : prev,
      );
      toast("Could not mark done — try again", "error");
    } finally {
      setDoneBusy((prev) => {
        const s = new Set(prev);
        s.delete(participant.id);
        return s;
      });
    }
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/mc/state", { cache: "no-store" });
      if (res.status === 403) {
        router.replace("/mc");
        return;
      }
      if (!res.ok) {
        setError(await responseError(res, "Failed to load portal"));
        return;
      }
      setState(await res.json());
      setError("");
    } catch {
      setError("Network error. Please try again.");
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/mc/state", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 403) {
          router.replace("/mc");
          return;
        }
        if (!res.ok) {
          setError(await responseError(res, "Failed to load portal"));
          return;
        }
        setState(await res.json());
        setError("");
      })
      .catch(() => {
        if (!cancelled) setError("Network error. Please try again.");
      });
    const socket: Socket = io(process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:3001", {
      withCredentials: true,
    });
    const refresh = () => void load();
    socket.on("score_submitted", refresh);
    socket.on("match_live", refresh);
    socket.on("match_complete", refresh);
    socket.on("phase_activated", refresh);
    socket.on("phase_completed", refresh);
    socket.on("bracket_generated", refresh);
    socket.on("registration_done", refresh);
    socket.on("registrations_reordered", refresh);
    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [load, router]);

  async function signOut() {
    await fetch("/api/mc/session", { method: "DELETE" });
    router.replace("/mc");
  }

  function runningOrderText(): string {
    if (!state) return "";
    const lines = [`${state.portal.toUpperCase()} — ${state.eventTitle}`, "RUNNING ORDER", ""];
    state.categories.forEach((c, i) => {
      lines.push(`${i + 1}. ${c.name}`);
      c.rounds.forEach((r) => {
        const active = c.activePhase?.id === r.id ? "  [ON NOW]" : "";
        const top = r.advanceCount != null ? `Top ${r.advanceCount}` : "no cut set";
        lines.push(`   - ${r.label ?? r.type} (${r.type}${r.matchSize === 3 ? ", 3-way" : ""}, ${top})${active}`);
      });
    });
    return lines.join("\n");
  }

  async function copyRunningOrder() {
    try {
      await navigator.clipboard.writeText(runningOrderText());
      toast("Running order copied — paste it anywhere", "success");
    } catch {
      toast("Could not copy — select the text manually", "error");
    }
  }

  if (!state && !error) {
    return (
      <main className="mx-auto w-full max-w-7xl px-md py-section md:px-xl">
        <ListSkeleton rows={5} />
      </main>
    );
  }

  if (!state) {
    return (
      <main className="mx-auto w-full max-w-7xl px-md py-section md:px-xl">
        <EmptyState
          title="Portal unreachable"
          description={error || "Could not load the portal."}
          action={<Button onClick={() => void load()}>Retry</Button>}
        />
      </main>
    );
  }

  const waHref = `https://wa.me/?text=${encodeURIComponent(runningOrderText())}`;
  const activeCategory = state.categories.find((c) => c.id === activeCategoryId) ?? null;

  return (
    <main className="mx-auto w-full max-w-7xl px-md pb-section pt-lg md:px-xl">
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div className="min-w-0">
          <p className="text-body-xs font-bold uppercase tracking-[0.2em] text-accent">{state.portal}</p>
          <h1 className="mt-1 font-display text-display-md uppercase tracking-wide">{state.eventTitle}</h1>
          <p className="mt-1 text-body-sm text-ink-muted">
            {state.label} · {state.role} · {state.eventStatus}
          </p>
        </div>
        <div className="flex flex-wrap gap-sm">
          <Button variant="secondary" size="sm" onClick={() => void copyRunningOrder()}>
            Copy running order
          </Button>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center justify-center rounded-md border border-line-strong px-3 text-button-sm text-ink transition-colors hover:border-accent hover:text-accent"
          >
            WhatsApp
          </a>
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            Refresh
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            Exit
          </Button>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-md rounded-lg border border-accent/40 bg-accent/10 px-md py-md text-body-sm break-words text-accent"
        >
          {error}
        </p>
      ) : null}

      {!activeCategory && state.categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Ask the organizer to add categories to this event."
        />
      ) : null}

      {!activeCategory && state.categories.length > 0 ? (
        <div className="mt-lg grid gap-md sm:grid-cols-2 lg:grid-cols-3">
          {state.categories.map((category) => (
            <CategoryCard
              key={category.id}
              category={category}
              onOpen={() => setActiveCategoryId(category.id)}
            />
          ))}
        </div>
      ) : null}

      <div className="mt-lg space-y-xl">
        {(activeCategory ? [activeCategory] : []).map((category) => {
          const needle = (categoryQueries[category.id] ?? "").trim().toLowerCase();
          const visibleParticipants = needle
            ? category.participants.filter((p) =>
                `${p.name} ${p.memberNames.join(" ")} ${p.crew ?? ""} ${p.seed != null ? `seed ${p.seed}` : ""}`
                  .toLowerCase()
                  .includes(needle),
              )
            : category.participants;
          const visibleMatches = needle
            ? category.matches.filter((m) =>
                `${m.lanes.map((lane) => `${lane.name} ${lane.seed ?? ""} ${lane.crew ?? ""} ${lane.style ?? ""} ${lane.musicFileName ?? ""}`).join(" ")} r${m.round} m${m.position}`
                  .toLowerCase()
                  .includes(needle),
              )
            : category.matches;

          const serialById = new Map(category.participants.map((p, i) => [p.id, i + 1]));
          const doneCount = category.participants.filter((p) => p.done).length;

          const phaseLine = phaseLineOf(category);

          const noBattle = NO_BATTLE_ROUND.includes(category.activePhase?.type ?? "");

          return (
            <section key={category.id} className="rounded-lg border border-line bg-paper-soft p-md sm:p-lg">
              <div className="flex flex-wrap items-start justify-between gap-md">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveCategoryId(null)}
                    className="mb-xs font-mono text-body-xs uppercase text-ink-muted hover:text-accent"
                  >
                    ← All categories
                  </button>
                  <h2 className="font-display text-title-md uppercase tracking-wide">{category.name}</h2>
                  <p className="mt-xs text-body-sm text-ink-muted">{phaseLine}</p>
                </div>
                <Input
                  type="search"
                  aria-label={`Find an artist in ${category.name}`}
                  value={categoryQueries[category.id] ?? ""}
                  onChange={(e) => setCategoryQueries((q) => ({ ...q, [category.id]: e.target.value }))}
                  placeholder="Find an artist…"
                  className="h-9 w-40 sm:w-48"
                />
              </div>

              {category.rounds.length > 0 ? (
                <div className="mt-md">
                  <div className="flex gap-xs">
                    {category.rounds.map((round) => {
                      const done = round.phaseStatus === "COMPLETE" || round.phaseStatus === "ACTIVE";
                      return (
                        <div
                          key={round.id}
                          className={`h-2 flex-1 ${done ? "bg-accent" : "bg-line"}`}
                          title={`${round.label ?? round.type} — ${round.phaseStatus ?? "PENDING"}`}
                        />
                      );
                    })}
                  </div>
                  <div className="mt-xs flex text-[0.6rem] font-mono uppercase text-ink-muted">
                    {category.rounds.map((round) => (
                      <span key={round.id} className="flex-1 truncate px-xs">
                        {round.label ?? round.type.replace("_", " ")}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="mt-md space-y-1">
                {category.rounds.map((r) => (
                  <p key={r.id} className="text-body-sm text-ink-muted">
                    <span className={category.activePhase?.id === r.id ? "font-bold text-ink" : ""}>
                      {r.label ?? r.type}
                    </span>{" "}
                    <span className="font-mono text-[0.65rem] uppercase">
                      {r.type}
                      {r.matchSize === 3 ? " · 3-way" : ""}
                      {r.advanceCount != null ? ` · Top ${r.advanceCount}` : ""}
                    </span>{" "}
                    {category.activePhase?.id === r.id ? <Badge tone="accent">On now</Badge> : <Badge>{r.phaseStatus ?? "PENDING"}</Badge>}
                  </p>
                ))}
              </div>

              <div className="mt-lg grid gap-sm lg:grid-cols-2">
                <NowNextCard
                  label="Current"
                  match={category.currentMatch}
                  categoryName={category.name}
                  phaseLabel={category.activePhase?.label ?? category.activePhase?.type ?? null}
                />
                <NowNextCard
                  label="Next"
                  match={category.nextMatch}
                  categoryName={category.name}
                  phaseLabel={category.activePhase?.label ?? category.activePhase?.type ?? null}
                />
              </div>

              <div className="mt-lg">
                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <p className="text-body-xs font-bold uppercase tracking-[0.2em] text-accent">
                    All artists ({category.participants.length}) · registration order · {doneCount} done
                  </p>
                  {needle ? (
                    <p className="text-body-xs text-ink-muted">{visibleParticipants.length} matching</p>
                  ) : null}
                </div>
                {category.participants.length === 0 ? (
                  <p className="mt-sm text-body-sm text-ink-muted">No artists registered yet.</p>
                ) : visibleParticipants.length === 0 ? (
                  <p className="mt-sm text-body-sm text-ink-muted">No artists for “{categoryQueries[category.id]}”.</p>
                ) : (
                  <ul className="mt-sm grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleParticipants.map((p) => (
                      <li
                        key={p.id}
                        className={`flex items-center gap-sm rounded border px-2.5 py-1.5 ${
                          p.done ? "border-success/50 bg-success/10" : "border-line bg-paper"
                        }`}
                      >
                        <span className="w-8 shrink-0 text-right font-mono text-xs font-bold text-accent">
                          {serialById.get(p.id) ?? "—"}.
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block break-words text-body-sm ${
                              p.status === "WITHDRAWN"
                                ? "text-ink-muted line-through"
                                : p.done
                                  ? "text-ink-muted"
                                  : "text-ink"
                            }`}
                          >
                            {p.name}
                            {p.seed != null ? (
                              <span className="ml-1 font-mono text-[0.6rem] text-ink-muted">#{p.seed}</span>
                            ) : null}
                          </span>
                          {p.memberNames.length > 1 ? (
                            <span className="block break-words text-[0.65rem] text-ink-muted">{p.memberNames.join(" · ")}</span>
                          ) : p.crew ? (
                            <span className="block break-words text-[0.65rem] uppercase text-ink-muted">{p.crew}</span>
                          ) : null}
                        </span>
                        {p.status === "CONFIRMED" ? (
                          <button
                            type="button"
                            onClick={() => void toggleDone(p, category.id)}
                            disabled={doneBusy.has(p.id)}
                            aria-label={`Mark ${p.name} done`}
                            className={`shrink-0 border px-2 py-1 font-mono text-[0.6rem] font-bold uppercase tracking-wide transition-colors disabled:opacity-60 ${
                              p.done
                                ? "border-success bg-success text-paper"
                                : "border-line-strong text-ink hover:border-success hover:text-success"
                            }`}
                          >
                            {p.done ? "Done ✓" : "Done"}
                          </button>
                        ) : (
                          <Badge tone={entryTone(p.status)}>{p.status}</Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-lg">
                <p className="text-body-xs font-bold uppercase tracking-[0.2em] text-accent">
                  {category.activePhase
                    ? `${category.activePhase.label ?? category.activePhase.type} bracket`
                    : "Bracket"}
                </p>
                {visibleMatches.length === 0 ? (
                  <p className="mt-sm text-body-sm text-ink-muted">
                    {needle
                      ? `No matches for “${categoryQueries[category.id]}”.`
                      : noBattle
                        ? "No battles in this round — call artists from the list above."
                        : category.activePhase
                          ? "No battles in this phase yet."
                          : "No active phase."}
                  </p>
                ) : null}
                {visibleMatches.map((match) => (
                  <div key={match.id} className="mt-sm rounded-md border border-line bg-paper p-md">
                    <div className="flex flex-wrap items-center justify-between gap-sm">
                      <div className="flex flex-wrap items-center gap-sm">
                        <p className="font-display text-title-sm uppercase tracking-wide">
                          Round {match.round} · Match {match.position}
                        </p>
                        <Badge tone={matchTone(match.status)}>{match.status}</Badge>
                        {match.matchSize === 3 ? (
                          <Badge>
                            {match.winnerCount === 2 ? "3-way · 2 winners" : "3-way · 1 winner"}
                          </Badge>
                        ) : null}
                      </div>
                      {match.winnerLocked ? <Badge tone="success">Winner locked</Badge> : null}
                    </div>

                    <div className="mt-md grid gap-sm sm:grid-cols-3">
                      {match.lanes.map((lane) => (
                        <div
                          key={lane.corner}
                          className={`rounded-md border border-l-4 border-line px-3 py-3 ${
                            cornerBorder[lane.corner] ?? ""
                          } ${
                            match.winnerId === lane.registrationId
                              ? "bg-accent/10 ring-1 ring-accent/40"
                              : match.runnerUpId === lane.registrationId
                                ? "bg-success/10 ring-1 ring-success/30"
                                : ""
                          }`}
                        >
                          <p className={`font-mono text-[0.6rem] uppercase ${cornerColor[lane.corner] ?? ""}`}>
                            {lane.corner}
                          </p>
                          <p
                            className={`mt-0.5 break-words font-display text-title-sm uppercase tracking-wide ${
                              match.winnerId === lane.registrationId || match.runnerUpId === lane.registrationId
                                ? "text-ink"
                                : ""
                            }`}
                          >
                            {lane.seed != null ? <span className="text-ink-muted">#{lane.seed} </span> : null}
                            {lane.name}
                          </p>
                          <p className="mt-1 font-mono text-[0.65rem] uppercase text-ink-muted">
                            {match.votes[lane.corner as keyof typeof match.votes] ?? 0} vote
                            {(match.votes[lane.corner as keyof typeof match.votes] ?? 0) === 1 ? "" : "s"}
                            {match.winnerId === lane.registrationId ? " · Winner" : ""}
                            {match.runnerUpId === lane.registrationId ? " · Runner-up" : ""}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}

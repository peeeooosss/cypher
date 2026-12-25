"use client";

import { useMemo, useState } from "react";
import {
  BORN_TO_DANCE_CRITERIA,
  CRITERION_VALUES,
  MAX_JUDGE_SCORE,
  MAX_TOTAL_SCORE,
  MAIN_JUDGE_COUNT,
  bornToDanceTotal,
  isBornToDanceComplete,
  type BornToDanceCriteria,
  type BornToDanceDraft,
} from "@/lib/born-to-dance-scoring";

export type BornToDanceReg = {
  id: string;
  seed: number | null;
  crew: string | null;
  teamName?: string | null;
  members?: { user: { name: string | null; username: string | null } }[];
  city: string | null;
  status: string;
  user: { name: string | null; email: string | null };
};

export type BornToDanceSavedScore = {
  score: number;
  criteria: BornToDanceCriteria;
  feedback?: string | null;
};

type Filter = "all" | "unscored" | "scored";

function displayName(reg: BornToDanceReg): string {
  return reg.teamName ?? reg.user.name ?? "Unnamed";
}

function subtitle(reg: BornToDanceReg): string {
  const members = reg.members && reg.members.length > 1
    ? reg.members.map((m) => m.user.name ?? m.user.username ?? "Unnamed").join(" · ")
    : null;
  return [reg.seed != null ? `Seed #${reg.seed}` : null, reg.crew, reg.city, members]
    .filter(Boolean)
    .join(" / ");
}

export function BornToDanceScoring({
  registrations,
  savedScores,
  submitting,
  onSubmit,
}: {
  registrations: BornToDanceReg[];
  savedScores: Record<string, BornToDanceSavedScore>;
  submitting: Record<string, boolean>;
  onSubmit: (registrationId: string, criteria: BornToDanceCriteria, feedback?: string) => Promise<void>;
}) {
  const active = useMemo(
    () => registrations.filter((r) => r.status !== "WITHDRAWN"),
    [registrations],
  );
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const firstUnscored = active.find((r) => !savedScores[r.id]);
    return (firstUnscored ?? active[0])?.id ?? null;
  });
  const [drafts, setDrafts] = useState<Record<string, BornToDanceDraft>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const needle = query.trim().toLowerCase();
  const visible = useMemo(() => {
    return active.filter((reg) => {
      if (filter === "scored" && !savedScores[reg.id]) return false;
      if (filter === "unscored" && savedScores[reg.id]) return false;
      if (!needle) return true;
      const haystack = [
        reg.teamName,
        reg.user.name,
        reg.crew,
        reg.city,
        reg.seed != null ? String(reg.seed) : null,
        ...(reg.members?.map((m) => `${m.user.name ?? ""} ${m.user.username ?? ""}`) ?? []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [active, filter, needle, savedScores]);

  const selectedIndex = visible.findIndex((r) => r.id === selectedId);
  const selected = active.find((r) => r.id === selectedId) ?? null;
  const scoredCount = active.filter((r) => savedScores[r.id]).length;

  function draftFor(regId: string): BornToDanceDraft {
    if (drafts[regId]) return drafts[regId];
    const saved = savedScores[regId];
    return saved ? { ...saved.criteria } : {};
  }

  function setCriterion(regId: string, key: (typeof BORN_TO_DANCE_CRITERIA)[number]["key"], value: number) {
    setDrafts((prev) => ({ ...prev, [regId]: { ...draftFor(regId), [key]: value } }));
  }

  function jumpToNextUnscored() {
    const next = [...visible.slice(selectedIndex + 1), ...visible.slice(0, selectedIndex + 1)]
      .find((r) => !savedScores[r.id] && r.id !== selectedId)
      ?? visible.find((r) => !savedScores[r.id]);
    if (next) setSelectedId(next.id);
  }

  function renderPanel(reg: BornToDanceReg) {
    const draft = draftFor(reg.id);
    const saved = savedScores[reg.id];
    const total = bornToDanceTotal(draft);
    const complete = isBornToDanceComplete(draft);
    const isSubmitting = submitting[reg.id] ?? false;
    const prev = selectedIndex > 0 ? visible[selectedIndex - 1] : null;
    const next = selectedIndex >= 0 && selectedIndex < visible.length - 1 ? visible[selectedIndex + 1] : null;

    return (
      <div className="border-2 border-accent bg-paper p-md">
        <div className="flex items-start justify-between gap-sm">
          <div className="min-w-0">
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.1em] text-accent">
              {saved ? "Update score" : "Score participant"}
            </p>
            <h3 className="mt-xs break-words font-display text-title-md uppercase leading-tight">
              {displayName(reg)}
            </h3>
            {subtitle(reg) ? (
              <p className="mt-xs break-words text-body-sm text-ink-muted">{subtitle(reg)}</p>
            ) : null}
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-title-md font-bold text-accent">{total}/{MAX_JUDGE_SCORE}</p>
            <p className="font-mono text-[0.6rem] uppercase text-ink-muted">
              {saved ? `saved ${saved.score}` : "not saved"}
            </p>
          </div>
        </div>

        <div className="mt-md space-y-sm">
          {BORN_TO_DANCE_CRITERIA.map((criterion) => {
            const value = draft[criterion.key];
            return (
              <div key={criterion.key} className="border-b border-line pb-sm last:border-b-0">
                <div className="flex items-center justify-between gap-sm">
                  <span className="text-body-sm font-bold uppercase">{criterion.label}</span>
                  <span className="font-mono text-body-sm text-accent">
                    {value == null ? "—" : value}/5
                  </span>
                </div>
                <div className="mt-xs grid grid-cols-6 gap-1">
                  {CRITERION_VALUES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-label={`${criterion.label} ${v}`}
                      aria-pressed={value === v}
                      className={`min-h-11 border font-mono text-body-md font-bold transition-colors ${
                        value === v
                          ? "border-accent bg-accent text-paper"
                          : "border-line bg-paper-soft text-ink hover:border-accent"
                      }`}
                      onClick={() => setCriterion(reg.id, criterion.key, v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <input
          className="mt-md w-full border border-line bg-paper px-md py-sm text-body-sm"
          placeholder="Optional feedback"
          value={feedback[reg.id] ?? saved?.feedback ?? ""}
          maxLength={500}
          onChange={(e) => setFeedback((prev) => ({ ...prev, [reg.id]: e.target.value }))}
        />

        <button
          type="button"
          disabled={!complete || isSubmitting}
          className="mt-md w-full border border-accent bg-accent px-lg py-md text-button-md font-bold uppercase text-paper disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => {
            if (!isBornToDanceComplete(draft)) return;
            void onSubmit(reg.id, draft, feedback[reg.id] ?? saved?.feedback ?? undefined);
          }}
        >
          {isSubmitting ? "Submitting..." : saved ? "Update score" : "Submit score"}
        </button>

        <div className="mt-sm grid grid-cols-2 gap-sm">
          <button
            type="button"
            disabled={!prev}
            className="border border-line px-md py-sm font-mono text-[0.65rem] uppercase hover:border-accent disabled:opacity-40"
            onClick={() => prev && setSelectedId(prev.id)}
          >
            ← Previous
          </button>
          <button
            type="button"
            disabled={!next}
            className="border border-line px-md py-sm font-mono text-[0.65rem] uppercase hover:border-accent disabled:opacity-40"
            onClick={() => next && setSelectedId(next.id)}
          >
            Next →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-md">
      <div className="border border-line p-lg">
        <p className="font-display text-title-md uppercase">Born to Dance — Finals judging</p>
        <p className="mt-xs text-body-sm text-ink-muted">
          {BORN_TO_DANCE_CRITERIA.length} criteria · whole numbers 0&ndash;5 · max {MAX_JUDGE_SCORE} per judge · {MAX_TOTAL_SCORE} for {MAIN_JUDGE_COUNT} main judges.
        </p>
        <p className="mt-sm font-mono text-body-sm font-bold text-accent">
          {scoredCount} / {active.length} scored
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-sm">
        <input
          className="min-w-48 flex-1 border border-line bg-paper px-md py-sm text-body-sm"
          placeholder="Search name, crew, seed..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {(["all", "unscored", "scored"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            className={`border px-md py-sm font-mono text-[0.65rem] uppercase ${
              filter === value ? "border-accent bg-accent text-paper" : "border-line text-ink-muted hover:border-accent"
            }`}
            onClick={() => setFilter(value)}
          >
            {value}
          </button>
        ))}
        <button
          type="button"
          className="border border-line px-md py-sm font-mono text-[0.65rem] uppercase hover:border-accent"
          onClick={jumpToNextUnscored}
        >
          Next unscored
        </button>
      </div>

      <div className="grid gap-md lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-xs lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          {visible.length === 0 ? (
            <p className="border border-line p-lg text-body-sm text-ink-muted">
              No participants match this filter.
            </p>
          ) : (
            visible.map((reg, index) => {
              const saved = savedScores[reg.id];
              const isSelected = reg.id === selectedId;
              return (
                <div key={reg.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(reg.id)}
                    className={`flex w-full items-center gap-sm border px-md py-sm text-left transition-colors ${
                      isSelected
                        ? "border-accent bg-accent/10"
                        : "border-line bg-paper-soft hover:border-accent"
                    }`}
                  >
                    <span className="shrink-0 font-mono text-[0.7rem] text-ink-muted">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-display text-body-md uppercase leading-tight">
                        {displayName(reg)}
                      </span>
                      {subtitle(reg) ? (
                        <span className="mt-xs block break-words text-[0.7rem] text-ink-muted">
                          {subtitle(reg)}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`shrink-0 border px-sm py-xs font-mono text-body-sm font-bold ${
                        saved
                          ? "border-accent bg-accent text-paper"
                          : "border-line text-ink-muted"
                      }`}
                    >
                      {saved ? `${saved.score}/${MAX_JUDGE_SCORE}` : "Score"}
                    </span>
                  </button>
                  {isSelected ? (
                    <div className="mt-xs lg:hidden">{renderPanel(reg)}</div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <div className="hidden lg:block">
          <div className="sticky top-md space-y-sm">
            {selected ? renderPanel(selected) : (
              <p className="border border-line p-lg text-body-sm text-ink-muted">
                Select a participant to score.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

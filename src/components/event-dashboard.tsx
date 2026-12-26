"use client";

import { useState, useEffect, useCallback, useRef, FormEvent, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { io } from "socket.io-client";
import { LiveLeaderboard } from "@/components/live-leaderboard";
import { PosterUpload } from "@/components/poster-upload";
import { usePricing } from "@/components/pricing-provider";
import { formatInr, isEventFlatFeePaid } from "@/lib/money";
import { BATTLE_FORMATS, CATEGORY_FORMAT_LABELS, COMPETITION_FORMATS, EVENT_TYPE_LABELS, EVENT_TYPE_LIST, defaultRosterSize, formatLabel, isCompetitionType, isWorkshopType } from "@/lib/event-types";
import { INDIAN_STATES } from "@/lib/states";
import { responseError } from "@/lib/client-error";
import { displayPhone } from "@/lib/phone";
import { MAX_JUDGE_SCORE, MAX_TOTAL_SCORE, MAIN_JUDGE_COUNT, isBornToDanceEvent } from "@/lib/born-to-dance-scoring";
import { downloadRosterXlsx } from "@/lib/registration-export";
import type { RegistrationRosterRow } from "@/lib/registration-roster";
import { AdvancementStudio } from "@/components/advancement-studio";
import { StaffCodesTab } from "@/components/staff-codes-tab";
import { EventJudgesManager, type EventJudgeRecord } from "@/components/event-judges-manager";
import { EventPhotosManager, type EventPhotoRecord } from "@/components/event-photos-manager";
import { EventOrganizerInfoManager } from "@/components/event-organizer-info-manager";
import { useToast } from "@/components/ui/toast";
import type { CategoryFormat, EventStatus, RoundType, RegistrationStatus, PaymentStatus } from "@/generated/prisma/enums";

type Round = {
  id: string;
  categoryId: string;
  order: number;
  type: RoundType;
  label: string | null;
  roundCount: number;
  roundDuration: number | null;
  advanceCount: number | null;
  matchSize?: number | null;
  phaseStatus: string | null;
};

type JudgeSlot = {
  id: string;
  code: string;
  name: string | null;
  isActive: boolean;
};

type JudgeSlotWithCategory = JudgeSlot & {
  category: { id: string; name: string };
};

type PrizePool = {
  id: string;
  categoryId: string;
  totalAmount: number;
  currency: string;
  distribution: unknown;
  isPaid: boolean;
  paidAt: Date | null;
};

type Category = {
  id: string;
  eventId: string;
  name: string;
  format: CategoryFormat | null;
  minMembers: number;
  maxMembers: number;
  entryFee: number | null;
  entryCurrency: string;
  rounds: Round[];
  judgeSlots: JudgeSlot[];
  prizePool: PrizePool | null;
  _count: { registrations: number; registrationMembers: number };
  currentPhaseOrder: number | null;
};

type EventWithRelations = {
  id: string;
  organizerId: string;
  title: string;
  slug: string;
  startsAt: Date;
  status: EventStatus;
  description: string | null;
  eventType: string | null;
  posterUrl: string | null;
  posterFileKey: string | null;
  venue: string | null;
  googleMapsUrl: string | null;
  city: string | null;
  state: string | null;
  organizerPhotoUrl: string | null;
  organizerPhotoFileKey: string | null;
  organizerBio: string | null;
  flatFee: number | null;
  flatFeePaid: boolean;
  flatFeePaymentStatus: PaymentStatus | null;
  commissionDue: number | null;
  commissionPaid: boolean;
  commissionPaymentStatus: PaymentStatus | null;
  commissionPaymentMethod: string | null;
  commissionPaymentSentAt: Date | string | null;
  eventDetails: string | null;
  accommodationAvailable: boolean;
  accommodationDetails: string | null;
  foodAvailable: boolean;
  foodDetails: string | null;
  rulesAndRegulations: string | null;
  registrationInstructions: string | null;
  contactDetails: string | null;
  lastRegistrationAt: Date | string | null;
  checkInInstructions: string | null;
  showPublicLeaderboard: boolean;
  categories: Category[];
  judges: EventJudgeRecord[];
  eventPhotos: EventPhotoRecord[];
  judgeSlots: JudgeSlotWithCategory[];
  scheduleItems: EventScheduleItem[];
  notices: EventNotice[];
};

type EventScheduleItem = {
  id: string;
  eventId: string;
  title: string;
  startTime: Date | string;
  endTime: Date | string | null;
  description: string | null;
  displayOrder: number;
  isPublished: boolean;
};

type EventNotice = {
  id: string;
  eventId: string;
  title: string;
  message: string;
  link: string | null;
  publishedAt: Date | string;
  isArchived: boolean;
};

type RegistrationRow = {
  id: string;
  userId: string;
  categoryId: string;
  status: RegistrationStatus;
  seed: number | null;
  callOrder: number | null;
  style: string | null;
  crew: string | null;
  experience: string | null;
  entryFee: number | null;
  entryCurrency: string | null;
  paid: boolean;
  paidAt: Date | null;
  paidClaimedAt: Date | null;
  user: { name: string | null; email: string | null; phone: string | null; whatsappNumber: string | null };
  teamName?: string | null;
  choreographerName?: string | null;
  address?: string | null;
  age?: number | null;
  auditionCity?: string | null;
  musicFileName?: string | null;
  musicFileUrl?: string | null;
  format?: CategoryFormat | null;
  members?: Array<{ id: string; userId: string; role: string; status: string; user: { id: string; name: string | null; username: string | null; whatsappNumber: string | null } }>;
};

const TABS = ["Overview", "Event Info", "Schedule", "Notices", "Categories", "Judges", "Photos", "Registrations", "Prizes", "Leaderboard", "MC / Host", "Control Room"] as const;

const STATUS_OPTIONS: EventStatus[] = ["DRAFT", "PUBLISHED", "LIVE", "COMPLETED"];

type PhaseType = "1v1" | "3 way" | "Cypher" | "Competition score";

const BATTLE_PHASE_TYPE_OPTIONS: PhaseType[] = ["1v1", "3 way", "Cypher", "Competition score"];
const SCORE_PHASE_TYPE_OPTIONS: PhaseType[] = ["Cypher", "Competition score"];

function phaseTypeOptionsFor(eventType: string | null): PhaseType[] {
  return isCompetitionType(eventType) ? SCORE_PHASE_TYPE_OPTIONS : BATTLE_PHASE_TYPE_OPTIONS;
}

function phaseTypeOfRound(round: { type: RoundType; matchSize?: number | null }): PhaseType {
  if (round.type === "CYPHER") return "Cypher";
  if (round.type === "QUALIFIER") return "Competition score";
  return (round.matchSize ?? 2) === 3 ? "3 way" : "1v1";
}

function battleRoundTypeFor(format: CategoryFormat | null | undefined): RoundType {
  switch (format) {
    case "BATTLE_2V2":
      return "BATTLE_2V2";
    case "BATTLE_3V3":
      return "BATTLE_3V3";
    case "CREW_VS_CREW":
      return "CREW_VS_CREW";
    default:
      return "BATTLE_1V1";
  }
}

function roundShapeForPhaseType(
  phaseType: PhaseType,
  format: CategoryFormat | null | undefined,
): { type: RoundType; matchSize: number } {
  switch (phaseType) {
    case "1v1":
      return { type: battleRoundTypeFor(format), matchSize: 2 };
    case "3 way":
      return { type: battleRoundTypeFor(format), matchSize: 3 };
    case "Cypher":
      return { type: "CYPHER", matchSize: 2 };
    case "Competition score":
      return { type: "QUALIFIER", matchSize: 2 };
  }
}

export function EventDashboard({ event: initialEvent }: { event: EventWithRelations }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<string>("Overview");
  const [event, setEvent] = useState(initialEvent);
  const [prevInitialEvent, setPrevInitialEvent] = useState(initialEvent);
  if (prevInitialEvent !== initialEvent) {
    setPrevInitialEvent(initialEvent);
    setEvent(initialEvent);
  }
  const [controlRoomKey, setControlRoomKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState("");
  const [phaseAction, setPhaseAction] = useState<string | null>(null);
  const [categoryQueries, setCategoryQueries] = useState<Record<string, string>>({});

  const refresh = () => router.refresh();

  const refreshControlRoom = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/events/${event.id}/dashboard`);
      if (res.ok) {
        const data = await res.json();
        setEvent({ ...data, startsAt: new Date(data.startsAt) });
        setControlRoomKey((k) => k + 1);
      } else {
        setNotice(await responseError(res, "Failed to refresh control room"));
      }
    } catch {
      setNotice("Failed to refresh control room");
    } finally {
      setRefreshing(false);
    }
  }, [event.id]);

  useEffect(() => {
    const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:3001", {
      withCredentials: true,
    });

    const refreshAfterSocketEvent = () => {
      void refreshControlRoom();
    };

    const joinEvent = () => {
      socket.emit("join_event_room", { eventId: event.id, role: "organizer" }, (ack: { ok: boolean; error?: string }) => {
        if (!ack.ok) setNotice(ack.error ?? "Unable to join live event updates");
      });
    };

    socket.on("connect", joinEvent);
    socket.on("score_submitted", refreshAfterSocketEvent);
    socket.on("match_live", refreshAfterSocketEvent);
    socket.on("score_locked", refreshAfterSocketEvent);
    socket.on("match_complete", refreshAfterSocketEvent);

    return () => {
      socket.off("connect", joinEvent);
      socket.off("score_submitted", refreshAfterSocketEvent);
      socket.off("match_live", refreshAfterSocketEvent);
      socket.off("score_locked", refreshAfterSocketEvent);
      socket.off("match_complete", refreshAfterSocketEvent);
      socket.disconnect();
    };
  }, [event.id, refreshControlRoom]);

  const rewindCategory = async (categoryId: string) => {
    if (!window.confirm("Go back to the previous phase? Current phase brackets, scores, and results will be deleted.")) return;
    setPhaseAction(`${categoryId}:rewind`);
    try {
      const res = await fetch(`/api/categories/${categoryId}/rewind-phase`, { method: "POST" });
      if (res.ok) {
        setNotice("Returned to the previous phase");
        await refreshControlRoom();
      } else {
        setNotice(await responseError(res, "Failed to rewind phase"));
      }
    } catch {
      setNotice("Failed to rewind phase");
    } finally {
      setPhaseAction(null);
    }
  };

  const visibleTabs: string[] = isWorkshopType(event.eventType)
    ? TABS.filter((tab) => tab !== "Judges" && tab !== "Prizes" && tab !== "Leaderboard" && tab !== "Control Room")
    : [...TABS];

  const resolvedTab = visibleTabs.includes(activeTab) ? activeTab : "Overview";

  return (
    <div className="mt-section">
      <div className="flex flex-wrap gap-sm mb-xl">
        {visibleTabs.map((tab) => (
          <button
            key={tab}
            className={`border px-md py-sm text-button-md font-bold uppercase ${
              resolvedTab === tab
                ? "border-accent bg-accent text-paper"
                : "border-line bg-paper text-ink hover:border-accent"
            }`}
            onClick={() => setActiveTab(tab)}
            type="button"
          >
            {tab}
          </button>
        ))}
      </div>

      {resolvedTab === "Overview" && (
        <OverviewTab event={event} setEvent={setEvent} onEditInfo={() => setActiveTab("Event Info")} />
      )}
      {resolvedTab === "Event Info" && (
        <EventInfoTab event={event} setEvent={setEvent} />
      )}
      {resolvedTab === "Schedule" && (
        <ScheduleTab event={event} refresh={refreshControlRoom} />
      )}
      {resolvedTab === "Notices" && (
        <NoticesTab event={event} refresh={refreshControlRoom} />
      )}
      {resolvedTab === "Categories" && (
        <CategoriesTab event={event} refresh={refreshControlRoom} refreshing={refreshing} />
      )}
      {resolvedTab === "Judges" && (
        <JudgesTab event={event} refresh={refreshControlRoom} />
      )}
      {resolvedTab === "Photos" && (
        <div className="space-y-section">
          {!isWorkshopType(event.eventType) ? (
            <section>
              <div className="mb-lg">
                <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Photos</p>
                <h3 className="mt-xs font-display text-title-lg uppercase">Judge bio &amp; photo</h3>
                <p className="mt-xs text-body-sm text-ink-muted">
                  These judges appear with photo and bio on the public event page.
                </p>
              </div>
              <EventJudgesManager
                eventId={event.id}
                initialJudges={event.judges ?? []}
                onChanged={() => void refreshControlRoom()}
              />
            </section>
          ) : null}
          <section>
            <div className="mb-lg">
              <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Photos</p>
              <h3 className="mt-xs font-display text-title-lg uppercase">Event highlights</h3>
              <p className="mt-xs text-body-sm text-ink-muted">
                Up to 6 photos (each under 3.5MB) from your event — shown on the event page and the
                public gallery.
              </p>
            </div>
            <EventPhotosManager
              eventId={event.id}
              initialPhotos={event.eventPhotos ?? []}
              onChanged={() => void refreshControlRoom()}
            />
          </section>
          <section>
            <div className="mb-lg">
              <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Photos</p>
              <h3 className="mt-xs font-display text-title-lg uppercase">Organizer photo &amp; bio</h3>
              <p className="mt-xs text-body-sm text-ink-muted">
                Display organizer/studio photo and bio on the public event page.
              </p>
            </div>
            <EventOrganizerInfoManager
              eventId={event.id}
              initialPhotoUrl={event.organizerPhotoUrl}
              initialPhotoFileKey={event.organizerPhotoFileKey}
              initialBio={event.organizerBio}
              onChanged={() => void refreshControlRoom()}
            />
          </section>
        </div>
      )}
      {resolvedTab === "Registrations" && (
        <RegistrationsTab event={event} />
      )}
      {resolvedTab === "Prizes" && (
        <PrizesTab event={event} refresh={refresh} />
      )}
      {resolvedTab === "Leaderboard" && (
        <LiveLeaderboard eventId={event.id} title="Leaderboard" />
      )}
      {resolvedTab === "MC / Host" && (
        <StaffCodesTab
          eventId={event.id}
          eventTitle={event.title}
          eventStartsAt={event.startsAt}
          categories={event.categories}
        />
      )}
      {resolvedTab === "Control Room" && (
        <div className="space-y-xl">
          <div className="flex flex-wrap items-center justify-between gap-md">
            <div className="flex items-center gap-sm">
              {notice ? <div className="border border-accent bg-paper-soft p-md text-body-sm text-accent">{notice} <button onClick={() => setNotice("")}>&times;</button></div> : null}
            </div>
            <button
              className="border border-line px-lg py-sm font-bold uppercase text-ink hover:border-accent disabled:opacity-60"
              onClick={() => void refreshControlRoom()}
              disabled={refreshing}
              type="button"
            >
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
          {isCompetitionType(event.eventType) && (
            <div className="mb-lg border border-accent bg-paper p-md">
              <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Competition mode</p>
              <p className="mt-xs text-body-sm text-ink-muted">
                Single-point scoring — no 1v1 battles. Judges score each performer 0&ndash;10 with optional feedback, then you advance the top performers to the next round.
              </p>
            </div>
          )}
          {event.status !== "LIVE" ? (
            <div className="border border-line p-xl text-center">
              <p className="font-display text-title-md uppercase text-ink-muted">Event is not live</p>
              <p className="mt-sm text-body-sm text-ink-muted">Switch event status to LIVE in the Overview tab to access the Control Room.</p>
            </div>
          ) : (
            event.categories.map((category) => (
              <div key={category.id} className="border border-line bg-paper-soft p-lg">
                <div className="flex flex-wrap items-center justify-between gap-md">
                  <div>
                    <h3 className="font-display text-title-md uppercase">{category.name}</h3>
                    <p className="mt-xs text-body-sm text-ink-muted">
                      {category.currentPhaseOrder != null 
                         ? `Phase ${(category.currentPhaseOrder ?? 0) + 1} of ${category.rounds.length}: ${category.rounds.find(r => r.order === category.currentPhaseOrder)?.label ?? 'Active'}`
                        : category.rounds.every(r => r.phaseStatus === "COMPLETE") ? 'All phases complete' : 'Not started'}
                    </p>
                  </div>
                  <label className="flex items-center gap-sm">
                    <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Search</span>
                    <input
                      type="search"
                      value={categoryQueries[category.id] ?? ""}
                      onChange={(e) => setCategoryQueries((q) => ({ ...q, [category.id]: e.target.value }))}
                      placeholder="Find an artist…"
                      className="w-48 border border-line bg-paper px-sm py-xs text-body-sm"
                    />
                  </label>
                </div>
                
                <div className="mt-lg">
                  <div className="flex gap-xs">
                    {category.rounds.map((round) => {
                      const isComplete = round.phaseStatus === "COMPLETE";
                      const isActive = round.phaseStatus === "ACTIVE";
                      const bg = isComplete ? "bg-accent" : isActive ? "bg-accent" : "bg-line";
                      return (
                        <div key={round.id} className={`h-2 flex-1 ${bg}`} 
                          title={`${round.label ?? round.type} — ${round.phaseStatus}`} />
                      );
                    })}
                  </div>
                  <div className="mt-xs flex text-[0.6rem] font-mono uppercase text-ink-muted">
                    {category.rounds.map(round => (
                      <span key={round.id} className="flex-1 truncate px-xs">{round.label ?? round.type.replace('_', ' ')}</span>
                    ))}
                  </div>
                </div>

                <div className="mt-lg flex flex-wrap gap-sm">
                  {category.currentPhaseOrder == null && category.rounds.some(r => r.phaseStatus === "PENDING") && (
                    <button className="border border-accent bg-accent px-lg py-sm font-bold uppercase text-paper"
                      disabled={phaseAction !== null}
                      onClick={async () => {
                        setPhaseAction(`${category.id}:start`);
                        try {
                          const res = await fetch(`/api/categories/${category.id}/start-phase`, { method: "POST" });
                          if (res.ok) {
                            setNotice("Phase started");
                            await refreshControlRoom();
                          } else {
                            setNotice(await responseError(res, "Failed to start phase"));
                          }
                        } catch {
                          setNotice("Network error. Please try again.");
                        } finally {
                          setPhaseAction(null);
                        }
                      }}>
                      Start {category.rounds.find(r => r.phaseStatus === "PENDING")?.label ?? "Phase"}
                    </button>
                  )}
                  
                  {category.currentPhaseOrder != null && category.rounds.find(r => r.order === category.currentPhaseOrder && r.phaseStatus === "ACTIVE") && (
                    <>
                      <button className="border border-accent px-lg py-sm font-bold uppercase text-accent hover:bg-accent hover:text-paper"
                        disabled={phaseAction !== null}
                        onClick={async () => {
                          setPhaseAction(`${category.id}:advance`);
                          try {
                            const res = await fetch(`/api/categories/${category.id}/advance-phase`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({}),
                            });
                            if (res.ok) {
                              setNotice("Advanced to the next phase");
                              await refreshControlRoom();
                            } else {
                              setNotice(await responseError(res, "Failed to advance phase"));
                            }
                          } catch {
                            setNotice("Network error. Please try again.");
                          } finally {
                            setPhaseAction(null);
                          }
                        }}>
                        {phaseAction === `${category.id}:advance` ? "Advancing..." : "Advance to next phase"}
                      </button>
                      {category.rounds.some((round) => round.order < (category.currentPhaseOrder ?? 0)) && (
                        <button
                          className="border border-line px-lg py-sm font-bold uppercase text-ink hover:border-accent disabled:opacity-60"
                          disabled={phaseAction !== null}
                          onClick={() => void rewindCategory(category.id)}
                        >
                          {phaseAction === `${category.id}:rewind` ? "Rewinding..." : "Back to previous phase"}
                        </button>
                      )}
                      {["CYPHER", "QUALIFIER"].includes(category.rounds.find((r) => r.order === category.currentPhaseOrder)?.type ?? "") && (
                        <span className="text-body-sm text-ink-muted">
                          {category.rounds.find((r) => r.order === category.currentPhaseOrder)?.type === "CYPHER"
                             ? "Cypher round — no battles. Pick the entries who advance below."
                             : "Qualifier round — pick the entries who advance below."}
                        </span>
                      )}
                      {(() => {
                        const activePhase = category.rounds.find((r) => r.order === category.currentPhaseOrder && r.phaseStatus === "ACTIVE");
                        if (!activePhase) return null;
                        return (
                          <div className="w-full">
                            <AdvancementStudio
                              key={`${category.id}-${activePhase.id}-${controlRoomKey}`}
                              categoryId={category.id}
                              categoryName={category.name}
                              roundId={activePhase.id}
                              phaseLabel={activePhase.label ?? activePhase.type}
                              advanceCount={activePhase.advanceCount}
                              onChanged={() => void refreshControlRoom()}
                            />
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>

                {category.currentPhaseOrder == null && category.rounds.length > 1 && category.rounds.every((round) => round.phaseStatus === "COMPLETE") && (
                  <button
                    className="mt-md border border-line px-lg py-sm font-bold uppercase text-ink hover:border-accent disabled:opacity-60"
                    disabled={phaseAction !== null}
                    onClick={() => void rewindCategory(category.id)}
                  >
                    {phaseAction === `${category.id}:rewind` ? "Rewinding..." : "Back to previous phase"}
                  </button>
                )}

                {category.rounds.length > 0 && (
                  <button
                    className="mt-md border border-accent px-lg py-sm font-bold uppercase text-accent hover:bg-accent hover:text-paper disabled:opacity-60"
                    disabled={phaseAction !== null}
                    onClick={async () => {
                      if (!window.confirm(`Reset ${category.name}? All phase results, brackets, scores, advancement history, and withdrawals will be cleared. Registrations will be restored, reseeded, and the first phase will go live.`)) return;
                      setPhaseAction(`${category.id}:reset`);
                      try {
                        const res = await fetch(`/api/categories/${category.id}/reset`, { method: "POST" });
                        if (res.ok) {
                          setNotice("Category reset — first phase is live");
                          await refreshControlRoom();
                        } else {
                          setNotice(await responseError(res, "Failed to reset category"));
                        }
                      } catch {
                        setNotice("Network error. Please try again.");
                      } finally {
                        setPhaseAction(null);
                      }
                    }}
                  >
                    {phaseAction === `${category.id}:reset` ? "Resetting..." : "Reset"}
                  </button>
                )}

                {category.currentPhaseOrder != null && ["CYPHER", "QUALIFIER"].includes(category.rounds.find((r) => r.order === category.currentPhaseOrder)?.type ?? "") && (
                  <CypherDancerPicker
                    key={`${category.id}-${controlRoomKey}`}
                    eventId={event.id}
                    eventSlug={event.slug}
                    categoryId={category.id}
                    query={categoryQueries[category.id] ?? ""}
                    advanceCount={category.rounds.find((r) => r.order === category.currentPhaseOrder)?.advanceCount ?? null}
                    onResult={(ok, message) => {
                      setNotice(ok ? "Advancement confirmed" : message ?? "Failed to advance");
                      if (ok) void refreshControlRoom();
                    }}
                  />
                )}

                {category.currentPhaseOrder != null && (() => {
                  const currentPhase = category.rounds.find(r => r.order === category.currentPhaseOrder && r.phaseStatus === "ACTIVE");
                   if (!currentPhase || !["BATTLE_1V1","BATTLE_2V2","BATTLE_3V3","BATTLE_4V4","CREW_VS_CREW","FINAL"].includes(currentPhase.type)) return null;
                   return (
                      <BracketView
                        key={`${category.id}-${controlRoomKey}`}
                        categoryId={category.id}
                        eventId={event.id}
                        phaseLabel={currentPhase.label ?? currentPhase.type}
                        advanceCount={currentPhase.advanceCount}
                        query={categoryQueries[category.id] ?? ""}
                      />
                   );
                })()}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function OverviewTab({
  event,
  setEvent,
  onEditInfo,
}: {
  event: EventWithRelations;
  setEvent: (e: EventWithRelations) => void;
  onEditInfo: () => void;
}) {
  const router = useRouter();
  const pricing = usePricing();
  const commissionPct = Math.round(pricing.commissionBps / 100);
  const [saving, setSaving] = useState(false);
  const [boardSaving, setBoardSaving] = useState(false);
  const [error, setError] = useState("");

  const flatFeePaid = isEventFlatFeePaid(event);

  async function handleBoardToggle() {
    setError("");
    setBoardSaving(true);
    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ showPublicLeaderboard: !event.showPublicLeaderboard }),
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to update leaderboard visibility"));
        return;
      }
      const updated = await res.json();
      setEvent({ ...event, showPublicLeaderboard: updated.showPublicLeaderboard, startsAt: new Date(updated.startsAt) });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBoardSaving(false);
    }
  }

  async function handleStatusChange(status: EventStatus) {
    setError("");
    setSaving(true);
    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { code?: string; error?: unknown } | null;
        if (err?.code === "COMMISSION_REQUIRED") {
          setError(typeof err.error === "string" ? err.error : "Commission required");
          router.push(`/organizer/${event.id}/bill#commission`);
          return;
        }
        setError(typeof err?.error === "string" ? err.error : "Failed to update status");
        return;
      }
      const updated = await res.json();
      setEvent({ ...event, ...updated, startsAt: new Date(updated.startsAt) });
      if (Array.isArray(updated.bracketWarnings) && updated.bracketWarnings.length > 0) {
        setError(`Brackets were not generated — ${updated.bracketWarnings.join("; ")}. Generate them from the Control Room once rosters are ready.`);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const totalRegistrations = event.categories.reduce(
    (s, c) => s + c._count.registrations,
    0,
  );
  const totalMembers = event.categories.reduce((sum, category) => sum + category._count.registrationMembers, 0);
  const totalJudgeSlots = event.judgeSlots.length;

  return (
    <div className="space-y-xl">
      {!flatFeePaid ? (
        event.flatFeePaymentStatus === "PENDING" ? (
          <div className="flex flex-wrap items-center justify-between gap-md border border-accent bg-paper-soft p-lg">
            <div>
              <p className="font-display text-title-md uppercase text-accent">Payment sent — waiting for confirmation</p>
              <p className="mt-xs text-body-sm text-ink-muted">
                Your {formatInr(event.flatFee ?? 0)} flat fee is being verified. It usually takes a few minutes.
              </p>
            </div>
            <Link
              href={`/organizer/${event.id}/bill`}
              className="border border-accent bg-accent px-lg py-sm font-bold uppercase text-paper"
            >
              View bill
            </Link>
          </div>
        ) : (
        <div className="flex flex-wrap items-center justify-between gap-md border border-accent bg-paper-soft p-lg">
          <div>
            <p className="font-display text-title-md uppercase text-accent">Pay the flat fee to activate</p>
            <p className="mt-xs text-body-sm text-ink-muted">
              This event needs a {formatInr(event.flatFee ?? 0)} flat fee before it can be published or go live.
            </p>
          </div>
          <Link
            href={`/organizer/${event.id}/bill`}
            className="border border-accent bg-accent px-lg py-sm font-bold uppercase text-paper"
          >
            Pay flat fee
          </Link>
        </div>
        )
      ) : null}

      <div className="grid gap-xl lg:grid-cols-3">
      <div className="space-y-md lg:col-span-2">
      <div className="border border-line p-lg">
        <div className="flex flex-wrap items-start justify-between gap-md">
          <div className="min-w-0">
            <p className="font-mono text-[0.7rem] uppercase text-ink-muted">Event</p>
            <p className="mt-xs font-display text-title-md uppercase">{event.title}</p>
            <p className="mt-xs text-body-sm text-ink-muted">
              {[event.city, event.state, event.venue].filter(Boolean).join(" · ") || "Location not set"}
            </p>
            <p className="mt-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
              {new Date(event.startsAt).toLocaleString()} · /events/{event.slug}
            </p>
            {event.description ? (
              <p className="mt-sm line-clamp-3 max-w-2xl text-body-sm text-ink-muted">{event.description}</p>
            ) : null}
          </div>
          {event.posterUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={event.posterUrl}
              alt={`${event.title} poster`}
              className="h-28 w-20 shrink-0 border border-line object-cover"
            />
          ) : null}
        </div>
        <button
          type="button"
          onClick={onEditInfo}
          className="mt-md border border-line px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-ink transition-colors hover:border-accent hover:text-accent"
        >
          Edit event info
        </button>
      </div>

      <div className="border border-line p-lg">
        <p className="font-mono text-[0.7rem] uppercase text-ink-muted">Status</p>
        <div className="mt-sm flex flex-wrap gap-sm">
          {STATUS_OPTIONS.map((s) => {
            const blocked =
              !flatFeePaid && (s === "PUBLISHED" || s === "LIVE");
            return (
              <button
                key={s}
                type="button"
                title={blocked ? "Pay the flat fee first" : undefined}
                disabled={blocked || saving}
                className={`border px-md py-sm text-button-md font-bold uppercase disabled:cursor-not-allowed disabled:opacity-40 ${
                  event.status === s
                    ? "border-accent bg-accent text-paper"
                    : "border-line bg-paper text-ink hover:border-accent"
                }`}
                onClick={() => handleStatusChange(s)}
              >
                {s}
              </button>
            );
          })}
        </div>
        {error && <p className="mt-md text-body-sm text-accent">{error}</p>}
      </div>

      <div className="border border-line p-lg">
        <p className="font-mono text-[0.7rem] uppercase text-ink-muted">Public leaderboard</p>
        <p className="mt-sm text-body-sm text-ink-muted">
          {event.showPublicLeaderboard
            ? "Results are visible to everyone. Turn this off to hide standings from the public during the event — you and registered artists can still see them."
            : "Results are hidden from the public. Only you and registered artists can see the standings."}
        </p>
        <button
          type="button"
          disabled={boardSaving}
          onClick={() => void handleBoardToggle()}
          className={`mt-md border px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] disabled:opacity-60 ${
            event.showPublicLeaderboard
              ? "border-line text-ink hover:border-accent"
              : "border-accent bg-accent text-paper"
          }`}
        >
          {boardSaving ? "Saving..." : event.showPublicLeaderboard ? "Hide leaderboard" : "Show leaderboard"}
        </button>
      </div>
      </div>

      <div className="space-y-md">
        <div className="border border-line p-lg">
          <p className="font-mono text-[0.7rem] uppercase text-ink-muted">Stats</p>
          <div className="mt-md space-y-sm">
            <div className="flex justify-between text-body-sm">
              <span>Categories</span>
              <span className="font-mono text-accent">{event.categories.length}</span>
            </div>
            <div className="flex justify-between text-body-sm">
              <span>Registrations</span>
               <span className="font-mono text-accent">{totalRegistrations} entries</span>
             </div>
             <div className="flex justify-between text-body-sm">
               <span>Dancers / members</span>
               <span className="font-mono text-accent">{totalMembers}</span>
            </div>
            <div className="flex justify-between text-body-sm">
              <span>Judge slots</span>
              <span className="font-mono text-accent">{totalJudgeSlots}</span>
            </div>
          </div>
        </div>

        <div className="border border-line p-lg">
          <p className="font-mono text-[0.7rem] uppercase text-ink-muted">Billing</p>
          <div className="mt-md space-y-sm">
            <div className="flex justify-between text-body-sm">
              <span>Flat fee</span>
              {flatFeePaid ? (
                <span className="font-mono text-accent">{formatInr(event.flatFee ?? 0)} paid</span>
              ) : (
                <span className="font-mono text-accent">
                  <Link href={`/organizer/${event.id}/bill`} className="underline">
                    {formatInr(event.flatFee ?? 0)} — pay
                  </Link>
                </span>
              )}
            </div>
            <div className="flex justify-between text-body-sm">
              <span>Commission</span>
              {event.commissionDue != null && event.commissionDue > 0 ? (
                <span className="font-mono text-accent">{formatInr(event.commissionDue)}</span>
              ) : (
                <span className="font-mono text-ink-muted">{commissionPct}% at completion</span>
              )}
            </div>
          </div>

          {event.commissionDue != null && event.commissionDue > 0 && !event.commissionPaid ? (
            <div className="mt-md border border-accent bg-paper p-md">
              {event.commissionPaymentStatus === "PENDING" ? (
                <div>
                  <p className="text-body-sm font-bold uppercase text-accent">
                    Commission sent — waiting for confirmation
                  </p>
                  <p className="mt-xs text-body-sm text-ink-muted">
                    We&apos;re verifying your transfer
                    {event.commissionPaymentSentAt ? ` sent ${new Date(event.commissionPaymentSentAt).toLocaleString()}` : ""}.
                    Refresh this page later.
                  </p>
                  <Link
                    href={`/organizer/${event.id}/bill#commission`}
                    className="mt-md inline-block border border-line px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-ink hover:border-accent hover:text-accent"
                  >
                    View bill
                  </Link>
                </div>
              ) : (
                <div>
                  <p className="text-body-sm font-bold uppercase text-accent">
                    Commission not paid — {formatInr(event.commissionDue)}
                  </p>
                  <p className="mt-xs text-body-sm text-ink-muted">
                    Settle the {commissionPct}% commission on confirmed entries before marking the event Completed.
                  </p>
                  <Link
                    href={`/organizer/${event.id}/bill#commission`}
                    className="mt-md inline-block border border-accent bg-accent px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-paper"
                  >
                    Pay commission
                  </Link>
                </div>
              )}
            </div>
          ) : null}

          {event.commissionPaid ? (
            <p className="mt-md border border-accent bg-accent/10 px-md py-sm font-mono text-[0.7rem] uppercase tracking-[0.1em] text-accent">
              Commission paid — {formatInr(event.commissionDue ?? 0)}
            </p>
          ) : null}
        </div>
</div>
      </div>
    </div>
  );
}

function EventInfoTab({
  event,
  setEvent,
}: {
  event: EventWithRelations;
  setEvent: (e: EventWithRelations) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handlePosterChange(value: string | null, fileKey: string | null) {
    setError("");
    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ posterUrl: value, posterFileKey: fileKey }),
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to update poster"));
        return;
      }
      const updated = await res.json();
      setEvent({ ...event, ...updated, startsAt: new Date(updated.startsAt) });
    } catch {
      setError("Network error. Please try again.");
    }
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSaving(true);
    const form = new FormData(e.currentTarget);
    const body: Record<string, unknown> = {};

    const title = form.get("title") as string;
    const slug = form.get("slug") as string;
    const venue = form.get("venue") as string;
    const googleMapsUrl = form.get("googleMapsUrl") as string;
    const city = form.get("city") as string;
    const state = form.get("state") as string;
    const startsAt = form.get("startsAt") as string;
    const description = form.get("description") as string;
    const eventType = form.get("eventType") as string;

    if (title && title !== event.title) body.title = title;
    if (slug && slug !== event.slug) body.slug = slug;
    body.venue = venue || null;
    body.googleMapsUrl = googleMapsUrl || null;
    body.city = city || null;
    body.state = state || null;
    body.description = description || null;
    body.eventType = eventType || null;
    if (startsAt) body.startsAt = new Date(startsAt).toISOString();

    body.eventDetails = form.get("eventDetails") as string || null;
    body.accommodationAvailable = form.get("accommodationAvailable") === "on";
    body.accommodationDetails = form.get("accommodationDetails") as string || null;
    body.foodAvailable = form.get("foodAvailable") === "on";
    body.foodDetails = form.get("foodDetails") as string || null;
    body.rulesAndRegulations = form.get("rulesAndRegulations") as string || null;
    body.registrationInstructions = form.get("registrationInstructions") as string || null;
    body.contactDetails = form.get("contactDetails") as string || null;
    body.checkInInstructions = form.get("checkInInstructions") as string || null;
    const lastReg = form.get("lastRegistrationAt") as string;
    body.lastRegistrationAt = lastReg ? new Date(lastReg).toISOString() : null;

    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to save"));
        return;
      }
      const updated = await res.json();
      setEvent({ ...event, ...updated, startsAt: new Date(updated.startsAt) });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="border border-line p-lg" onSubmit={handleSave}>
      <p className="font-display text-title-md uppercase">Event Information</p>

      <div className="mt-lg space-y-xl">
        <section>
          <h3 className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Identity</h3>
          <div className="mt-sm grid gap-md md:grid-cols-2">
            <label className="block">
              <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Title</span>
              <input
                className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
                name="title"
                defaultValue={event.title}
                placeholder="Event title"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Slug</span>
              <input
                className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
                name="slug"
                defaultValue={event.slug}
                placeholder="event-slug"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Venue</span>
              <input
                className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
                name="venue"
                defaultValue={event.venue ?? ""}
                placeholder="Venue"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[0.7rem] uppercase text-ink-muted">City</span>
              <input
                className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
                name="city"
                defaultValue={event.city ?? ""}
                placeholder="City"
              />
            </label>
            <label className="block md:col-span-2">
              <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Google Maps link</span>
              <input
                className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
                name="googleMapsUrl"
                type="url"
                defaultValue={event.googleMapsUrl ?? ""}
                placeholder="https://maps.app.goo.gl/... (directions link)"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[0.7rem] uppercase text-ink-muted">State</span>
              <select
                className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
                name="state"
                defaultValue={event.state ?? ""}
              >
                <option value="">Select a state</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Starts at</span>
              <input
                className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
                name="startsAt"
                type="datetime-local"
                defaultValue={event.startsAt.toISOString().slice(0, 16)}
              />
            </label>
            <label className="block md:col-span-2">
              <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Event type</span>
              <select
                className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
                name="eventType"
                defaultValue={event.eventType ?? ""}
              >
                <option value="">Select a type</option>
                {EVENT_TYPE_LIST.map((t) => (
                  <option key={t} value={t}>{EVENT_TYPE_LABELS[t]}</option>
                ))}
              </select>
            </label>
            <label className="block md:col-span-2">
              <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Short description</span>
              <textarea
                className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
                name="description"
                rows={4}
                defaultValue={event.description ?? ""}
                placeholder="Short description — shown on the public event page"
              />
            </label>
          </div>
          <div className="mt-md">
            <p className="font-mono text-[0.7rem] uppercase text-ink-muted">Poster</p>
            <div className="mt-xs max-w-64">
              <PosterUpload initial={event.posterUrl} onChange={handlePosterChange} />
            </div>
          </div>
        </section>

        <section className="border-t border-line pt-xl">
          <h3 className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Event Details</h3>
          <textarea
            className="mt-sm w-full border border-line bg-paper px-md py-sm text-body-sm"
            name="eventDetails"
            rows={6}
            defaultValue={event.eventDetails ?? ""}
            placeholder="Detailed event description, highlights, what to expect..."
          />
        </section>

        <section className="border-t border-line pt-xl">
          <h3 className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Accommodation</h3>
          <label className="mt-sm flex items-center gap-sm">
            <input type="checkbox" name="accommodationAvailable" defaultChecked={event.accommodationAvailable} className="border border-line bg-paper" />
            <span className="font-mono text-sm">Accommodation available</span>
          </label>
          <textarea
            className="mt-sm w-full border border-line bg-paper px-md py-sm text-body-sm"
            name="accommodationDetails"
            rows={3}
            defaultValue={event.accommodationDetails ?? ""}
            placeholder="Hotel options, booking details, nearby stays..."
          />
        </section>

        <section className="border-t border-line pt-xl">
          <h3 className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Food & Catering</h3>
          <label className="mt-sm flex items-center gap-sm">
            <input type="checkbox" name="foodAvailable" defaultChecked={event.foodAvailable} className="border border-line bg-paper" />
            <span className="font-mono text-sm">Food available</span>
          </label>
          <textarea
            className="mt-sm w-full border border-line bg-paper px-md py-sm text-body-sm"
            name="foodDetails"
            rows={3}
            defaultValue={event.foodDetails ?? ""}
            placeholder="Meal arrangements, catering info, dietary options..."
          />
        </section>

        <section className="border-t border-line pt-xl">
          <h3 className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Rules & Regulations</h3>
          <textarea
            className="mt-sm w-full border border-line bg-paper px-md py-sm text-body-sm"
            name="rulesAndRegulations"
            rows={6}
            defaultValue={event.rulesAndRegulations ?? ""}
            placeholder="Competition rules, code of conduct, prohibited items, judging criteria..."
          />
        </section>

        <section className="border-t border-line pt-xl">
          <h3 className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Registration Instructions</h3>
          <textarea
            className="mt-sm w-full border border-line bg-paper px-md py-sm text-body-sm"
            name="registrationInstructions"
            rows={4}
            defaultValue={event.registrationInstructions ?? ""}
            placeholder="How to register, payment deadlines, required documents, team formation rules..."
          />
        </section>

        <section className="border-t border-line pt-xl">
          <h3 className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Contact & Check-in</h3>
          <textarea
            className="mt-sm w-full border border-line bg-paper px-md py-sm text-body-sm"
            name="contactDetails"
            rows={3}
            defaultValue={event.contactDetails ?? ""}
            placeholder="Organizer contact, emergency contact, WhatsApp group link..."
          />
          <label className="mt-sm block">
            <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Last Registration Date</span>
            <input
              className="mt-xs w-full md:w-64 border border-line bg-paper px-md py-sm text-body-sm"
              type="datetime-local"
              name="lastRegistrationAt"
              defaultValue={event.lastRegistrationAt ? new Date(event.lastRegistrationAt).toISOString().slice(0, 16) : ""}
            />
          </label>
          <textarea
            className="mt-sm w-full border border-line bg-paper px-md py-sm text-body-sm"
            name="checkInInstructions"
            rows={3}
            defaultValue={event.checkInInstructions ?? ""}
            placeholder="Check-in time, location, what to bring, ID requirements..."
          />
        </section>

        {error && <p className="mt-md text-body-sm text-accent">{error}</p>}
        <button
          className="mt-lg border border-accent bg-accent px-lg py-sm font-bold uppercase text-paper disabled:opacity-60"
          disabled={saving}
          type="submit"
        >
          {saving ? "Saving..." : "Save Event Information"}
        </button>
      </div>
    </form>
  );
}

function ScheduleTab({
  event,
  refresh,
}: {
  event: EventWithRelations;
  refresh: () => void;
}) {
  const [items, setItems] = useState<EventScheduleItem[]>(event.scheduleItems?.sort((a, b) => a.displayOrder - b.displayOrder) ?? []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<EventScheduleItem>>({});
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  function startEdit(item: EventScheduleItem) {
    setEditingId(item.id);
    const startTimeStr = item.startTime instanceof Date ? item.startTime.toISOString().slice(0, 16) : item.startTime;
    const endTimeStr = item.endTime instanceof Date ? item.endTime.toISOString().slice(0, 16) : (item.endTime ?? "");
    setFormData({ ...item, startTime: startTimeStr, endTime: endTimeStr });
  }

  function cancelEdit() {
    setEditingId(null);
    setFormData({});
  }

  async function handleSave(itemId: string, isNew = false) {
    const startValue = typeof formData.startTime === "string" ? formData.startTime : "";
    if (!startValue || Number.isNaN(new Date(startValue).getTime())) {
      toast("Set a start time for the schedule item", "error");
      return;
    }
    if (!formData.title?.trim()) {
      toast("Give the schedule item a title", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/events/${event.id}/schedule`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: isNew ? undefined : itemId, ...formData, startTime: new Date(startValue).toISOString(), endTime: formData.endTime ? new Date(formData.endTime).toISOString() : null, eventId: event.id }),
      });
      if (!res.ok) throw new Error(await responseError(res, "Failed to save"));
      const saved = (await res.json()) as EventScheduleItem;
      setItems((prev) => {
        if (isNew) return [...prev, saved].sort((a, b) => a.displayOrder - b.displayOrder);
        return prev.map((item) => (item.id === saved.id ? saved : item));
      });
      cancelEdit();
      refresh();
      toast(isNew ? "Schedule item added" : "Schedule item saved", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(itemId: string) {
    if (!window.confirm("Delete this schedule item?")) return;
    try {
      const res = await fetch(`/api/events/${event.id}/schedule/${itemId}`, { method: "DELETE" });
      if (!res.ok) throw new Error(await responseError(res, "Failed to delete"));
      setItems((prev) => prev.filter((item) => item.id !== itemId));
      if (editingId === itemId) cancelEdit();
      refresh();
      toast("Schedule item deleted", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete", "error");
    }
  }

  function startNew() {
    setEditingId("new");
    setFormData({ title: "", startTime: "", endTime: "", description: "", displayOrder: items.length, isPublished: true });
  }

  return (
    <div className="space-y-xl">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted">
          {items.length} schedule item{items.length !== 1 ? "s" : ""}
        </p>
        <button type="button" onClick={startNew} className="border border-accent bg-accent px-md py-sm font-bold uppercase text-paper">
          + Add Schedule Item
        </button>
      </div>

      {editingId === "new" ? (
        <div className="border border-accent bg-paper-soft p-lg">
          <p className="font-display text-title-md uppercase">New schedule item</p>
          <div className="mt-md space-y-sm">
            <input className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.title ?? ""} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Title (e.g., Registration, Check-in, Finals)" />
            <div className="grid gap-sm md:grid-cols-2">
              <input type="datetime-local" className="border border-line bg-paper px-md py-sm text-body-sm" value={typeof formData.startTime === "string" ? formData.startTime : ""} onChange={(e) => setFormData({ ...formData, startTime: e.target.value })} placeholder="Start time" required />
              <input type="datetime-local" className="border border-line bg-paper px-md py-sm text-body-sm" value={typeof formData.endTime === "string" ? formData.endTime : ""} onChange={(e) => setFormData({ ...formData, endTime: e.target.value })} placeholder="End time (optional)" />
            </div>
            <textarea className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.description ?? ""} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Description" rows={2} />
            <label className="flex items-center gap-sm">
              <input type="checkbox" checked={formData.isPublished ?? true} onChange={(e) => setFormData({ ...formData, isPublished: e.target.checked })} className="border border-line bg-paper" />
              <span className="font-mono text-sm">Published</span>
            </label>
            <div className="flex gap-sm">
              <button onClick={() => handleSave("", true)} disabled={saving} className="border border-accent bg-accent px-md py-sm font-bold uppercase text-paper disabled:opacity-60">
                {saving ? "Saving..." : "Add item"}
              </button>
              <button onClick={cancelEdit} className="border border-line px-md py-sm font-bold uppercase hover:border-accent">
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {items.length === 0 ? (
        <p className="border border-line p-lg text-ink-muted">No schedule items yet. Add the first one.</p>
      ) : (
        <div className="space-y-md">
          {items.map((item) => (
            <div key={item.id} className="border border-line bg-paper-soft p-lg">
              {editingId === item.id ? (
                <div className="space-y-sm">
                  <input className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Title (e.g., Registration, Check-in, Finals)" />
                  <div className="grid gap-sm md:grid-cols-2">
                    <input type="datetime-local" className="border border-line bg-paper px-md py-sm text-body-sm" value={formData.startTime instanceof Date ? formData.startTime.toISOString().slice(0, 16) : (formData.startTime ?? "")} onChange={(e) => setFormData({ ...formData, startTime: e.target.value })} placeholder="Start time" required />
                    <input type="datetime-local" className="border border-line bg-paper px-md py-sm text-body-sm" value={formData.endTime instanceof Date ? formData.endTime.toISOString().slice(0, 16) : (formData.endTime ?? "")} onChange={(e) => setFormData({ ...formData, endTime: e.target.value })} placeholder="End time (optional)" />
                  </div>
                  <textarea className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.description ?? ""} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Description" rows={2} />
                  <label className="flex items-center gap-sm">
                    <input type="checkbox" checked={formData.isPublished} onChange={(e) => setFormData({ ...formData, isPublished: e.target.checked })} className="border border-line bg-paper" />
                    <span className="font-mono text-sm">Published</span>
                  </label>
                  <div className="flex gap-sm">
                    <button onClick={() => handleSave(item.id)} disabled={saving} className="border border-accent bg-accent px-md py-sm font-bold uppercase text-paper disabled:opacity-60">
                      {saving ? "Saving..." : "Save"}
                    </button>
                    <button onClick={cancelEdit} className="border border-line px-md py-sm font-bold uppercase hover:border-accent">
                      Cancel
                    </button>
                    <button onClick={() => handleDelete(item.id)} className="border border-line px-md py-sm font-bold uppercase text-accent hover:border-accent">
                      Delete
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-md">
                  <div>
                    <p className="font-display text-title-md uppercase">{item.title}</p>
<p className="mt-xs text-body-sm text-ink-muted">
                      {new Date(item.startTime).toLocaleString()} {item.endTime ? ` – ${new Date(item.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}
                    </p>
                    {!item.isPublished && (
                      <p className="mt-xs font-mono text-[0.65rem] uppercase text-ink-muted">(Draft)</p>
                    )}
                    {item.description && <p className="mt-xs text-body-sm text-ink-muted">{item.description}</p>}
                  </div>
                  <div className="flex gap-sm">
                    <button onClick={() => startEdit(item)} className="border border-line px-md py-sm font-bold uppercase hover:border-accent">Edit</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function NoticesTab({
  event,
  refresh,
}: {
  event: EventWithRelations;
  refresh: () => void;
}) {
  const [notices, setNotices] = useState<EventNotice[]>(event.notices?.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()) ?? []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<EventNotice>>({});
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  function startEdit(notice: EventNotice) {
    setEditingId(notice.id);
    setFormData({ ...notice });
  }

  function cancelEdit() {
    setEditingId(null);
    setFormData({});
  }

  async function handleSave(noticeId: string, isNew = false) {
    if (!formData.title?.trim() || !formData.message?.trim()) {
      toast("A notice needs a title and a message", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/events/${event.id}/notices`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: isNew ? undefined : noticeId, ...formData, eventId: event.id }),
      });
      if (!res.ok) throw new Error(await responseError(res, "Failed to save"));
      const saved = (await res.json()) as EventNotice;
      setNotices((prev) => {
        const next = isNew ? [...prev, saved] : prev.map((n) => (n.id === saved.id ? saved : n));
        return next.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
      });
      cancelEdit();
      refresh();
      toast(isNew ? "Notice published" : "Notice saved", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(noticeId: string) {
    if (!window.confirm("Delete this notice?")) return;
    try {
      const res = await fetch(`/api/events/${event.id}/notices/${noticeId}`, { method: "DELETE" });
      if (!res.ok) throw new Error(await responseError(res, "Failed to delete"));
      setNotices((prev) => prev.filter((n) => n.id !== noticeId));
      if (editingId === noticeId) cancelEdit();
      refresh();
      toast("Notice deleted", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete", "error");
    }
  }

  async function handleArchive(noticeId: string, archive: boolean) {
    try {
      const res = await fetch(`/api/events/${event.id}/notices/${noticeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: archive }),
      });
      if (!res.ok) throw new Error(await responseError(res, "Failed to update"));
      const updated = (await res.json()) as EventNotice;
      setNotices((prev) =>
        prev.map((n) => (n.id === updated.id ? updated : n)).sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()),
      );
      refresh();
      toast(archive ? "Notice archived" : "Notice restored", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update", "error");
    }
  }

  function startNew() {
    setEditingId("new");
    setFormData({ title: "", message: "", link: "", isArchived: false });
  }

  const activeNotices = notices.filter((n) => !n.isArchived);
  const archivedNotices = notices.filter((n) => n.isArchived);

  return (
    <div className="space-y-xl">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted">
          {activeNotices.length} active notice{activeNotices.length !== 1 ? "s" : ""}
        </p>
        <button type="button" onClick={startNew} className="border border-accent bg-accent px-md py-sm font-bold uppercase text-paper">
          + Add Notice
        </button>
      </div>

      {editingId === "new" ? (
        <div className="border border-accent bg-paper-soft p-lg">
          <p className="font-display text-title-md uppercase">New notice</p>
          <div className="mt-md space-y-sm">
            <input className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.title ?? ""} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Notice title" required />
            <textarea className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.message ?? ""} onChange={(e) => setFormData({ ...formData, message: e.target.value })} placeholder="Message" rows={3} required />
            <input className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.link ?? ""} onChange={(e) => setFormData({ ...formData, link: e.target.value })} placeholder="Optional link (e.g., schedule, registration, external site)" />
            <div className="flex gap-sm">
              <button onClick={() => handleSave("", true)} disabled={saving} className="border border-accent bg-accent px-md py-sm font-bold uppercase text-paper disabled:opacity-60">
                {saving ? "Publishing..." : "Publish notice"}
              </button>
              <button onClick={cancelEdit} className="border border-line px-md py-sm font-bold uppercase hover:border-accent">Cancel</button>
            </div>
          </div>
        </div>
      ) : null}

      {activeNotices.length === 0 && archivedNotices.length === 0 ? (
        <p className="border border-line p-lg text-ink-muted">No notices yet. Add the first one.</p>
      ) : (
        <>
          {activeNotices.map((notice) => (
            <div key={notice.id} className="border border-line bg-paper-soft p-lg">
              {editingId === notice.id ? (
                <div className="space-y-sm">
                  <input className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Notice title" required />
                  <textarea className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.message} onChange={(e) => setFormData({ ...formData, message: e.target.value })} placeholder="Message" rows={3} required />
                  <input className="w-full border border-line bg-paper px-md py-sm text-body-sm" value={formData.link ?? ""} onChange={(e) => setFormData({ ...formData, link: e.target.value })} placeholder="Optional link (e.g., schedule, registration, external site)" />
                  <label className="flex items-center gap-sm">
                    <input type="checkbox" checked={formData.isArchived} onChange={(e) => setFormData({ ...formData, isArchived: e.target.checked })} className="border border-line bg-paper" />
                    <span className="font-mono text-sm">Archived</span>
                  </label>
                  <div className="flex gap-sm">
                    <button onClick={() => handleSave(notice.id)} disabled={saving} className="border border-accent bg-accent px-md py-sm font-bold uppercase text-paper disabled:opacity-60">
                      {saving ? "Saving..." : "Save"}
                    </button>
                    <button onClick={cancelEdit} className="border border-line px-md py-sm font-bold uppercase hover:border-accent">Cancel</button>
                    <button onClick={() => handleDelete(notice.id)} className="border border-line px-md py-sm font-bold uppercase text-accent hover:border-accent">Delete</button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-md">
                  <div>
                    <p className="font-display text-title-md uppercase">{notice.title}</p>
                    <p className="mt-sm text-body-md leading-relaxed text-ink-muted whitespace-pre-wrap">{notice.message}</p>
                    {notice.link && (
                      <a className="mt-sm inline-flex items-center gap-xs border border-accent bg-accent px-md py-xs font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-paper" href={notice.link} target="_blank" rel="noopener noreferrer">
                        Open Link
                      </a>
                    )}
                    <p className="mt-xs font-mono text-[0.65rem] uppercase text-ink-muted">Published: {new Date(notice.publishedAt).toLocaleString()}</p>
                  </div>
                  <div className="flex gap-sm">
                    <button onClick={() => startEdit(notice)} className="border border-line px-md py-sm font-bold uppercase hover:border-accent">Edit</button>
                    <button onClick={() => handleArchive(notice.id, true)} className="border border-line px-md py-sm font-bold uppercase text-ink-muted hover:border-accent">Archive</button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {archivedNotices.length > 0 && (
            <details className="border-t border-line pt-lg">
              <summary className="font-mono text-[0.7rem] uppercase text-ink-muted cursor-pointer">
                Archived Notices ({archivedNotices.length})
              </summary>
              <div className="mt-md space-y-md">
                {archivedNotices.map((notice) => (
                  <div key={notice.id} className="border border-line bg-paper-soft/50 p-lg opacity-60">
                    <p className="font-display text-title-md uppercase line-through">{notice.title}</p>
                    <p className="mt-sm text-body-sm text-ink-muted">{notice.message}</p>
                    <p className="mt-xs font-mono text-[0.65rem] uppercase text-ink-muted">Published: {new Date(notice.publishedAt).toLocaleString()}</p>
                    <button onClick={() => handleArchive(notice.id, false)} className="mt-sm border border-accent px-md py-sm font-bold uppercase text-accent hover:bg-accent hover:text-paper">
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}

function CategoriesTab({
  event,
  refresh,
  refreshing,
}: {
  event: EventWithRelations;
  refresh: () => void;
  refreshing?: boolean;
}) {
  return (
    <div className="space-y-xl">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted">
          {event.categories.length} categor{event.categories.length === 1 ? "y" : "ies"}
        </p>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="border border-line px-md py-xs font-mono text-[0.65rem] uppercase text-ink-muted hover:border-accent hover:text-accent disabled:opacity-60"
        >
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>
      {event.categories.map((category) => (
        <div key={category.id} className="border border-line p-lg">
          <div className="flex flex-wrap items-start justify-between gap-md">
            <div>
              <p className="font-display text-title-md uppercase">
                {category.name}
              </p>
              <p className="mt-xs text-body-sm text-ink-muted">
                {category._count.registrations} entries · {formatLabel(category.format ?? (isCompetitionType(event.eventType) ? "SOLO" : "BATTLE_1V1"))} · {category.minMembers === category.maxMembers ? category.minMembers : `${category.minMembers}–${category.maxMembers}`} members
              </p>
            </div>
             <CategoryFeeEditor category={category} eventType={event.eventType} refresh={refresh} />
          </div>

          {category.rounds.length > 0 && (
            <div className="mt-lg">
              <p className="font-mono text-[0.7rem] uppercase text-ink-muted">
                Round phases
              </p>
                <div className="mt-sm space-y-sm">
                  {category.rounds.map((round) => (
                    <RoundEditor
                      key={round.id}
                      categoryId={category.id}
                      eventType={event.eventType}
                      format={category.format}
                      round={round}
                      refresh={refresh}
                    />
                  ))}
                </div>
            </div>
          )}

          <AddRoundForm categoryId={category.id} eventType={event.eventType} format={category.format} refresh={refresh} />
        </div>
      ))}

      <AddCategoryForm eventId={event.id} eventType={event.eventType} refresh={refresh} />
    </div>
  );
}

function CategoryFeeEditor({
  category,
  eventType,
  refresh,
}: {
  category: Category;
  eventType: string | null;
  refresh: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [fee, setFee] = useState(category.entryFee?.toString() ?? "");
  const [currency, setCurrency] = useState(category.entryCurrency);
  const [format, setFormat] = useState<string>(category.format ?? (isCompetitionType(eventType) || isWorkshopType(eventType) ? "SOLO" : "BATTLE_1V1"));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSave() {
    setError("");
    setSaving(true);
    try {
      const res = await fetch(`/api/categories/${category.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryFee: fee ? Number(fee) : null,
          entryCurrency: currency || "INR",
          format,
        }),
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to update price"));
        return;
      }
      setEditing(false);
      refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="text-right">
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.1em] text-accent">
          {category.entryFee && category.entryFee > 0
            ? `${category.entryCurrency === "INR" ? "₹" : `${category.entryCurrency} `}${category.entryFee}`
            : "Free entry"}
        </p>
        <button
          className="mt-sm border border-line px-sm py-xs text-[0.7rem] font-bold uppercase hover:border-accent"
          onClick={() => {
            setFee(category.entryFee?.toString() ?? "");
            setCurrency(category.entryCurrency);
            setFormat(category.format ?? (isCompetitionType(eventType) || isWorkshopType(eventType) ? "SOLO" : "BATTLE_1V1"));
            setEditing(true);
          }}
          type="button"
        >
          Edit price
        </button>
      </div>
    );
  }

  return (
    <div className="border border-line bg-paper-soft p-md">
      <p className="font-mono text-[0.7rem] uppercase text-ink-muted">
        Entry price point
      </p>
      <div className="mt-sm flex flex-wrap items-center gap-sm">
         <input
          className="w-28 border border-line bg-paper px-sm py-xs text-body-sm"
          type="number"
          min={0}
          value={fee}
          onChange={(e) => setFee(e.target.value)}
          placeholder="Fee"
        />
        <input
          className="w-20 border border-line bg-paper px-sm py-xs text-body-sm"
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          placeholder="INR"
           maxLength={8}
         />
        <select className="border border-line bg-paper px-sm py-xs text-body-sm" value={format} onChange={(e) => setFormat(e.target.value)}>
          {(isCompetitionType(eventType) ? COMPETITION_FORMATS : isWorkshopType(eventType) ? ["SOLO"] : BATTLE_FORMATS).map((option) => <option key={option} value={option}>{CATEGORY_FORMAT_LABELS[option as keyof typeof CATEGORY_FORMAT_LABELS]}</option>)}
        </select>
        <button
          className="border border-accent bg-accent px-md py-xs text-[0.7rem] font-bold uppercase text-paper disabled:opacity-60"
          disabled={saving}
          onClick={() => void handleSave()}
          type="button"
        >
          {saving ? "..." : "Save"}
        </button>
        <button
          className="border border-line px-md py-xs text-[0.7rem] font-bold uppercase hover:border-accent"
          onClick={() => setEditing(false)}
          type="button"
        >
          Cancel
        </button>
      </div>
      {error && <p className="mt-sm text-body-sm text-accent">{error}</p>}
    </div>
  );
}

function RoundEditor({
  categoryId,
  eventType,
  format,
  round,
  refresh,
}: {
  categoryId: string;
  eventType: string | null;
  format: CategoryFormat | null;
  round: Round;
  refresh: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [phaseType, setPhaseType] = useState<PhaseType>(phaseTypeOfRound(round));
  const [label, setLabel] = useState(round.label ?? "");
  const [roundCount, setRoundCount] = useState(String(round.roundCount));
  const [roundDuration, setRoundDuration] = useState(round.roundDuration?.toString() ?? "");
  const [advanceCount, setAdvanceCount] = useState(round.advanceCount?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function openEditor() {
    setPhaseType(phaseTypeOfRound(round));
    setLabel(round.label ?? "");
    setRoundCount(String(round.roundCount));
    setRoundDuration(round.roundDuration?.toString() ?? "");
    setAdvanceCount(round.advanceCount?.toString() ?? "");
    setError("");
    setEditing(true);
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    try {
      const shape = roundShapeForPhaseType(phaseType, format);
      const res = await fetch(`/api/categories/${categoryId}/rounds/${round.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: shape.type,
          label: label.trim() || null,
          roundCount: Number(roundCount) || 1,
          roundDuration: roundDuration ? Number(roundDuration) : null,
          advanceCount: advanceCount ? Number(advanceCount) : null,
          matchSize: shape.matchSize,
        }),
      });

      if (!res.ok) {
        setError(await responseError(res, "Failed to update phase"));
        return;
      }

      setEditing(false);
      refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-sm border border-line bg-paper-soft px-md py-sm">
        <div className="text-body-sm">
          <span className="font-mono uppercase text-accent">{phaseTypeOfRound(round)}</span>{" "}
          {round.label && <span className="text-ink-muted">&mdash; {round.label}</span>}
          <span className="ml-sm text-ink-muted">
            ({round.roundCount} round{round.roundCount > 1 ? "s" : ""}
            {round.roundDuration ? `, ${round.roundDuration}s` : ""}
            {round.advanceCount != null ? `, advance ${round.advanceCount}` : ""})
          </span>
          {round.phaseStatus && round.phaseStatus !== "PENDING" && (
            <span className="ml-sm font-mono text-[0.6rem] uppercase text-ink-muted">[{round.phaseStatus}]</span>
          )}
        </div>
        <div className="flex gap-xs">
          <button
            className="border border-line px-sm py-xs text-[0.7rem] font-bold uppercase hover:border-accent"
            onClick={openEditor}
            type="button"
          >
            Edit phase
          </button>
          <DeleteRoundButton categoryId={categoryId} roundId={round.id} refresh={refresh} />
        </div>
      </div>
    );
  }

  const phaseTypeOptions = phaseTypeOptionsFor(eventType);

  return (
    <div className="border border-accent bg-paper-soft p-md">
      <div className="grid gap-sm sm:grid-cols-2">
        <label className="block">
          <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Phase type</span>
          <select
            className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
            value={phaseType}
            onChange={(event) => setPhaseType(event.target.value as PhaseType)}
          >
            {phaseTypeOptions.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </label>
        <input
          className="border border-line bg-paper px-md py-sm text-body-sm"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Label (e.g. Top 16)"
        />
        <input
          className="border border-line bg-paper px-md py-sm text-body-sm"
          type="number"
          min={1}
          value={roundCount}
          onChange={(event) => setRoundCount(event.target.value)}
          placeholder="Round count"
        />
        <input
          className="border border-line bg-paper px-md py-sm text-body-sm"
          type="number"
          min={1}
          value={roundDuration}
          onChange={(event) => setRoundDuration(event.target.value)}
          placeholder="Duration (seconds)"
        />
        <input
          className="border border-line bg-paper px-md py-sm text-body-sm sm:col-span-2"
          type="number"
          min={0}
          value={advanceCount}
          onChange={(event) => setAdvanceCount(event.target.value)}
          placeholder="Advance count"
        />
      </div>
      {error && <p className="mt-sm text-body-sm text-accent">{error}</p>}
      <div className="mt-md flex gap-sm">
        <button
          className="border border-accent bg-accent px-md py-xs text-[0.7rem] font-bold uppercase text-paper disabled:opacity-60"
          disabled={saving}
          onClick={() => void handleSave()}
          type="button"
        >
          {saving ? "Saving..." : "Save phase"}
        </button>
        <button
          className="border border-line px-md py-xs text-[0.7rem] font-bold uppercase hover:border-accent"
          onClick={() => setEditing(false)}
          type="button"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function DeleteRoundButton({
  categoryId,
  roundId,
  refresh,
}: {
  categoryId: string;
  roundId: string;
  refresh: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  async function handleDelete() {
    setDeleting(true);
    setError("");
    try {
      const res = await fetch(`/api/categories/${categoryId}/rounds/${roundId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to delete phase"));
        return;
      }
      refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setDeleting(false);
    }
  }
  return (
    <div>
      <button
        className="border border-line px-sm py-xs text-[0.7rem] font-bold uppercase text-accent hover:border-accent disabled:opacity-60"
        disabled={deleting}
        onClick={() => void handleDelete()}
        type="button"
      >
        {deleting ? "..." : "Delete"}
      </button>
      {error ? <p className="mt-xs text-[0.65rem] text-accent">{error}</p> : null}
    </div>
  );
}

function AddRoundForm({
  categoryId,
  eventType,
  format,
  refresh,
}: {
  categoryId: string;
  eventType: string | null;
  format: CategoryFormat | null;
  refresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const phaseTypeOptions = phaseTypeOptionsFor(eventType);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const form = new FormData(e.currentTarget);
    const phaseType = (form.get("phaseType") as PhaseType) || phaseTypeOptions[0];
    const shape = roundShapeForPhaseType(phaseType, format);
    try {
      const res = await fetch(`/api/categories/${categoryId}/rounds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: shape.type,
          matchSize: shape.matchSize,
          label: form.get("label") || undefined,
          roundCount: Number(form.get("roundCount")) || 1,
          roundDuration: form.get("roundDuration")
            ? Number(form.get("roundDuration"))
            : undefined,
          advanceCount: form.get("advanceCount")
            ? Number(form.get("advanceCount"))
            : undefined,
        }),
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to add round"));
        return;
      }
      setOpen(false);
      refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return (
      <button
        className="mt-md border border-line px-md py-sm text-body-sm font-bold uppercase hover:border-accent"
        onClick={() => setOpen(true)}
        type="button"
      >
        + Add round phase
      </button>
    );
  }

  return (
    <form className="mt-md border border-line bg-paper-soft p-md" onSubmit={handleSubmit}>
      <div className="grid gap-sm sm:grid-cols-2">
        <label className="block">
          <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Phase type</span>
          <select
            className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
            name="phaseType"
            defaultValue={phaseTypeOptions[0]}
            required
          >
            {phaseTypeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <input
          className="border border-line bg-paper px-md py-sm text-body-sm"
          name="label"
          placeholder="Label (e.g. Top 16)"
        />
        <input
          className="border border-line bg-paper px-md py-sm text-body-sm"
          name="roundCount"
          type="number"
          min={1}
          defaultValue={1}
          placeholder="Round count"
        />
        <input
          className="border border-line bg-paper px-md py-sm text-body-sm"
          name="roundDuration"
          type="number"
          min={1}
          placeholder="Duration (seconds)"
        />
        <input
          className="border border-line bg-paper px-md py-sm text-body-sm sm:col-span-2"
          name="advanceCount"
          type="number"
          min={0}
          placeholder="Advance count"
        />
      </div>
      {error && <p className="mt-sm text-body-sm text-accent">{error}</p>}
      <div className="mt-md flex gap-sm">
        <button
          className="border border-accent bg-accent px-lg py-sm font-bold uppercase text-paper disabled:opacity-60"
          disabled={submitting}
          type="submit"
        >
          {submitting ? "Adding..." : "Add"}
        </button>
        <button
          className="border border-line px-md py-sm font-bold uppercase hover:border-accent"
          onClick={() => setOpen(false)}
          type="button"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function AddCategoryForm({
  eventId,
  eventType,
  refresh,
}: {
  eventId: string;
  eventType: string | null;
  refresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [format, setFormat] = useState(
    isCompetitionType(eventType) ? "SOLO" : "BATTLE_1V1",
  );

  const roster = defaultRosterSize(format);
  const fixedSize = roster.min === roster.max;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const form = new FormData(e.currentTarget);
    try {
      const res = await fetch(`/api/events/${eventId}/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          format,
          maxCompetitors: form.get("maxCompetitors")
            ? Number(form.get("maxCompetitors"))
            : null,
          entryFee: form.get("entryFee") ? Number(form.get("entryFee")) : null,
          prizeAmount: form.get("prizeAmount")
            ? Number(form.get("prizeAmount"))
            : null,
        }),
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to add category"));
        return;
      }
      setOpen(false);
      refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return (
      <button
        className="border border-line px-md py-sm text-body-sm font-bold uppercase hover:border-accent"
        onClick={() => setOpen(true)}
        type="button"
      >
        + Add category
      </button>
    );
  }

  return (
    <form className="border border-line p-lg" onSubmit={handleSubmit}>
      <p className="font-display text-title-md uppercase">New category</p>
      <div className="mt-lg flex flex-wrap gap-sm">
        <input
          className="min-w-48 border border-line bg-paper px-md py-sm text-body-sm"
          name="name"
          required
          placeholder="Category name"
        />
        <select
          className="border border-line bg-paper px-md py-sm text-body-sm"
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          name="format"
        >
          {(isCompetitionType(eventType) ? COMPETITION_FORMATS : BATTLE_FORMATS).map((f) => (
            <option key={f} value={f}>{CATEGORY_FORMAT_LABELS[f]}</option>
          ))}
        </select>
        <label className="block">
          <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Maximum participants</span>
          <input
            className="w-36 border border-line bg-paper px-md py-sm text-body-sm"
            name="maxCompetitors"
            type="number"
            min={1}
            placeholder="e.g. 16"
          />
          <span className="mt-xs block font-mono text-[0.6rem] uppercase tracking-[0.08em] text-ink-muted">
            Max teams. Blank = unlimited.
          </span>
        </label>
        <span className="mb-xs self-center border border-line px-sm py-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
          {fixedSize ? `${roster.min} per entry` : `${roster.min}–${roster.max} per entry`}
        </span>
        <label className="block">
          <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Entry fee (₹)</span>
          <input
            className="w-32 border border-line bg-paper px-md py-sm text-body-sm"
            name="entryFee"
            type="number"
            min={0}
            placeholder="e.g. 500"
          />
        </label>
        <label className="block">
          <span className="font-mono text-[0.7rem] uppercase text-ink-muted">Prize pool (₹)</span>
          <input
            className="w-32 border border-line bg-paper px-md py-sm text-body-sm"
            name="prizeAmount"
            type="number"
            min={0}
            placeholder="e.g. 50000"
          />
        </label>
      </div>
      {error && <p className="mt-sm text-body-sm text-accent">{error}</p>}
      <div className="mt-md flex gap-sm">
        <button
          className="border border-accent bg-accent px-lg py-sm font-bold uppercase text-paper disabled:opacity-60"
          disabled={submitting}
          type="submit"
        >
          {submitting ? "Adding..." : "Create"}
        </button>
        <button
          className="border border-line px-md py-sm font-bold uppercase hover:border-accent"
          onClick={() => setOpen(false)}
          type="button"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function JudgesTab({
  event,
  refresh,
}: {
  event: EventWithRelations;
  refresh: () => void;
}) {
  return (
    <div className="space-y-xl">
      {event.categories.map((category) => (
        <div key={category.id} className="border border-line p-lg">
          <div className="flex flex-wrap items-center justify-between gap-md">
            <p className="font-display text-title-md uppercase">
              {category.name}
            </p>
          </div>

          <JudgeCodeForm
            eventId={event.id}
            categoryId={category.id}
            refresh={refresh}
          />

          {category.judgeSlots.length === 0 ? (
            <p className="mt-lg text-body-sm text-ink-muted">
              No judge slots yet.
            </p>
          ) : (
            <div className="mt-lg space-y-sm">
              {category.judgeSlots.map((slot) => (
                <JudgeSlotRow key={slot.id} slot={slot} refresh={refresh} />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function JudgeCodeForm({
  eventId,
  categoryId,
  refresh,
}: {
  eventId: string;
  categoryId: string;
  refresh: () => void;
}) {
  const [mode, setMode] = useState<"directory" | "manual">("directory");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ id: string; name: string | null; style: string | null; crew: string | null; city: string | null }>>([]);
  const [selected, setSelected] = useState<{ id: string; name: string | null } | null>(null);
  const [manualName, setManualName] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (mode !== "directory" || query.trim().length < 2) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/artists/search?q=${encodeURIComponent(query.trim())}`);
        if (!res.ok) {
          if (active) setError(await responseError(res, "Failed to search artists."));
          return;
        }
        if (active) setResults(await res.json());
      } catch {
        if (active) setError("Network error. Please try again.");
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, mode]);

  async function handleGenerate() {
    setGenerating(true);
    setError("");
    setGeneratedCode(null);

    const body: { categoryId: string; name?: string; judgeUserId?: string } = { categoryId };
    if (mode === "directory" && selected) {
      body.judgeUserId = selected.id;
      if (selected.name) body.name = selected.name;
    } else if (mode === "manual" && manualName.trim()) {
      body.name = manualName.trim();
    }

    if (!body.judgeUserId && !body.name) {
      setError("Pick an artist or enter a name.");
      setGenerating(false);
      return;
    }

    try {
      const res = await fetch(`/api/events/${eventId}/judge-slots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        setError(await responseError(res, "Failed to generate code."));
        return;
      }
      const data = await res.json();
      setGeneratedCode(data.code);
      setSelected(null);
      setManualName("");
      setQuery("");
      setResults([]);
      refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setGenerating(false);
    }
  }

  async function copyCode() {
    if (!generatedCode) return;
    await navigator.clipboard.writeText(generatedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mt-lg border border-line bg-paper-soft p-md">
      <div className="flex flex-wrap items-center gap-sm">
        <button
          type="button"
          className={`border px-sm py-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] ${
            mode === "directory" ? "border-accent bg-accent/10 text-accent" : "border-line text-ink-muted hover:border-accent"
          }`}
          onClick={() => setMode("directory")}
        >
          From artist directory
        </button>
        <button
          type="button"
          className={`border px-sm py-xs font-mono text-[0.65rem] uppercase tracking-[0.1em] ${
            mode === "manual" ? "border-accent bg-accent/10 text-accent" : "border-line text-ink-muted hover:border-accent"
          }`}
          onClick={() => setMode("manual")}
        >
          Manual name
        </button>
      </div>

      <div className="mt-md flex flex-wrap items-end gap-sm">
        {mode === "directory" ? (
          <div className="min-w-64 flex-1">
            <input
              className="w-full border border-line bg-paper px-md py-sm text-body-sm"
              placeholder={selected?.name ?? "Search artists..."}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (selected) setSelected(null);
                if (e.target.value.trim().length < 2) setResults([]);
              }}
            />
            {!selected && results.length > 0 ? (
              <ul className="mt-xs border border-line bg-paper">
                {results.map((artist) => (
                  <li key={artist.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-sm px-md py-sm text-left text-body-sm hover:bg-paper-soft"
                      onClick={() => {
                        setSelected({ id: artist.id, name: artist.name });
                        setQuery("");
                        setResults([]);
                      }}
                    >
                      <span className="font-bold uppercase">{artist.name ?? "Unnamed"}</span>
                      <span className="font-mono text-[0.65rem] uppercase text-ink-muted">
                        {[artist.style, artist.crew, artist.city].filter(Boolean).join(" · ")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <input
            className="min-w-64 flex-1 border border-line bg-paper px-md py-sm text-body-sm"
            placeholder="Judge name (outsider / abroad)"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
          />
        )}
        <button
          type="button"
          className="border border-line px-md py-sm text-body-sm font-bold uppercase hover:border-accent disabled:opacity-60"
          disabled={generating}
          onClick={() => void handleGenerate()}
        >
          {generating ? "..." : "+ Generate code"}
        </button>
      </div>

      {error ? <p className="mt-sm text-body-sm text-accent">{error}</p> : null}

      {generatedCode && (
        <div className="mt-md flex flex-wrap items-center gap-sm">
          <code className="border border-accent bg-paper-soft px-md py-sm font-mono text-display-lg text-accent">
            {generatedCode}
          </code>
          <button
            className="border border-line px-md py-sm text-body-sm font-bold uppercase hover:border-accent"
            onClick={() => void copyCode()}
            type="button"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
    </div>
  );
}

function JudgeSlotRow({
  slot,
  refresh,
}: {
  slot: JudgeSlot;
  refresh: () => void;
}) {
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState("");

  async function handleToggle() {
    setToggling(true);
    setError("");
    try {
      const res = await fetch(`/api/judge-slots/${slot.code}/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !slot.isActive }),
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to update judge slot"));
        return;
      }
      refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setToggling(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-sm border border-line bg-paper-soft px-md py-sm">
      <div className="text-body-sm">
        <code className="font-mono text-accent">{slot.code}</code>
        {slot.name && (
          <span className="ml-sm text-ink-muted">{slot.name}</span>
        )}
        {error ? <p className="mt-xs text-[0.65rem] text-accent">{error}</p> : null}
      </div>
      <button
        className={`border px-md py-xs text-[0.7rem] font-bold uppercase disabled:opacity-60 ${
          slot.isActive
            ? "border-line text-ink hover:border-accent"
            : "border-accent bg-accent text-paper"
        }`}
        disabled={toggling}
        onClick={() => void handleToggle()}
        type="button"
      >
        {slot.isActive ? "Deactivate" : "Activate"}
      </button>
    </div>
  );
}

function CypherDancerPicker({ eventId, eventSlug, categoryId, onResult, query = "", advanceCount = null }: { eventId: string; eventSlug?: string; categoryId: string; onResult: (ok: boolean, message?: string) => void; query?: string; advanceCount?: number | null }) {
  const router = useRouter();
  const [regs, setRegs] = useState<Array<{ id: string; user: { name: string | null }; teamName?: string | null; crew: string | null; seed: number | null; dancerScores: Array<{ score: number }>; members?: Array<{ status: string; user: { name: string | null; username: string | null } }> }>>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/events/${eventId}/registrations?categoryId=${categoryId}&status=CONFIRMED`);
        if (!res.ok) {
          if (!cancelled) setError(await responseError(res, "Failed to load entries."));
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          setRegs(Array.isArray(data) ? data : []);
          setError("");
        }
      } catch {
        if (!cancelled) setError("Network error. Please try again.");
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), 5000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [eventId, categoryId]);

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  const isBornToDance = isBornToDanceEvent(eventSlug);
  const scoreOf = (reg: (typeof regs)[number]) => reg.dancerScores.reduce((s, d) => s + d.score, 0);
  const hasScores = regs.some((reg) => reg.dancerScores.length > 0);
  const needle = query.trim().toLowerCase();
  const visibleRegs = needle
    ? regs.filter((reg) => {
        const haystack = [
          reg.user.name,
          reg.teamName,
          reg.crew,
          reg.seed != null ? `#${reg.seed}` : "",
          ...(reg.members?.map((member) => member.user.name ?? member.user.username ?? "") ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(needle);
      })
    : regs;
  const orderedRegs = [...visibleRegs].sort((a, b) => {
    const byScore = scoreOf(b) - scoreOf(a);
    if (byScore !== 0) return byScore;
    return (a.seed ?? Number.MAX_SAFE_INTEGER) - (b.seed ?? Number.MAX_SAFE_INTEGER);
  });

  const advance = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/categories/${categoryId}/cypher-advance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationIds: Array.from(selected) }),
      });
      if (res.ok) {
        setSelected(new Set());
        router.refresh();
        onResult(true);
      } else {
        onResult(false, await responseError(res, "Failed to advance"));
      }
    } catch {
      onResult(false, "Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-lg border-t border-line pt-md">
       <p className="font-mono text-[0.7rem] uppercase text-ink-muted mb-xs">Select entries to advance</p>
        <p className="mb-md text-body-sm text-ink-muted">
          Tick complete entries that move to the next round, then confirm. {hasScores ? "Ranked by total score, highest first." : ""}
          {isBornToDance ? ` Max ${MAX_TOTAL_SCORE} for ${MAIN_JUDGE_COUNT} main judges (${MAX_JUDGE_SCORE} each).` : ""}
        </p>
       {advanceCount != null && hasScores && !needle ? (
         <div className="mb-md flex flex-wrap items-center gap-sm">
           <button
             type="button"
             onClick={() => setSelected(new Set(orderedRegs.slice(0, advanceCount).map((r) => r.id)))}
             className="border border-accent px-md py-xs text-body-sm font-bold uppercase text-accent hover:bg-accent hover:text-paper"
           >
             Select top {advanceCount}
           </button>
           <span className="text-body-sm text-ink-muted">
             Cutoff: rank {advanceCount}
             {orderedRegs.length >= advanceCount
               ? ` — #${advanceCount} ${orderedRegs[advanceCount - 1]?.teamName ?? orderedRegs[advanceCount - 1]?.user.name ?? ""} (${scoreOf(orderedRegs[advanceCount - 1])}) vs #${advanceCount + 1} ${orderedRegs.length > advanceCount ? `${orderedRegs[advanceCount]?.teamName ?? orderedRegs[advanceCount]?.user.name ?? ""} (${scoreOf(orderedRegs[advanceCount])})` : "—"}`
               : ` — only ${orderedRegs.length} scored entries`}
           </span>
         </div>
       ) : null}
       {error ? <p className="mb-md text-body-sm text-accent">{error}</p> : null}
      {needle && orderedRegs.length === 0 ? (
        <p className="py-xs text-body-sm text-ink-muted">No entries match “{query.trim()}”.</p>
      ) : null}
      {orderedRegs.map((reg, index) => {
        const total = scoreOf(reg);
        const judgeCount = reg.dancerScores.length;
        return (
          <label key={reg.id} className="flex items-center gap-sm py-xs text-body-sm">
            <input type="checkbox" checked={selected.has(reg.id)} onChange={() => toggle(reg.id)} className="border border-line bg-paper" />
            <span className="w-6 shrink-0 text-right font-mono text-xs text-ink-muted">{index + 1}</span>
            <span className="w-10 shrink-0 font-mono text-xs text-ink-muted">{reg.seed != null ? `#${reg.seed}` : "—"}</span>
             <span className="flex-1">{reg.teamName ?? reg.user.name} {reg.members && reg.members.length > 1 ? <span className="ml-sm text-xs text-ink-muted">({reg.members.filter((member) => member.status === "ACCEPTED").map((member) => member.user.name ?? member.user.username).join(" · ")})</span> : reg.crew ? `(${reg.crew})` : ''}</span>
            <span className="font-mono text-sm text-accent">
              {judgeCount > 0
                ? isBornToDance
                  ? `${total}/${MAX_TOTAL_SCORE}`
                  : total
                : "—"}
            </span>
            <span className="w-20 text-right text-xs text-ink-muted">{judgeCount > 0 ? `${judgeCount} judge${judgeCount > 1 ? "s" : ""}` : "no score"}</span>
          </label>
        );
      })}
      <button
        className="mt-md border border-accent bg-accent px-lg py-sm font-bold uppercase text-paper disabled:cursor-not-allowed disabled:opacity-50"
        onClick={() => void advance()}
        disabled={busy || selected.size === 0}
      >
         Advance {selected.size} entr{selected.size === 1 ? "y" : "ies"}
      </button>
    </div>
  );
}

const MESSAGE_TEMPLATES = [
  {
    id: "event_reminder",
    label: "Event reminder",
    text: (eventTitle: string, date: string, venue: string | null, city: string | null) =>
      `Hi! Just a reminder about "${eventTitle}" on ${date}${venue ? ` at ${venue}` : ""}${city ? `, ${city}` : ""}. We're excited to see you there!`,
  },
  {
    id: "checkin_reminder",
    label: "Check-in reminder",
    text: (eventTitle: string, date: string, venue: string | null, city: string | null) =>
      `Reminder: Check-in for "${eventTitle}" starts soon on ${date}${venue ? ` at ${venue}` : ""}${city ? `, ${city}` : ""}. Please arrive early to complete registration.`,
  },
  {
    id: "payment_reminder",
    label: "Payment reminder",
    text: (eventTitle: string, amount?: number, currency?: string) =>
      `Reminder: Your entry fee for "${eventTitle}" ${amount ? `(${currency ?? "INR"} ${amount})` : ""} is still pending. Please complete payment to confirm your spot.`,
  },
  {
    id: "venue_details",
    label: "Venue & arrival details",
    text: (eventTitle: string, date: string, venue: string | null, address: string | null) =>
      `Venue details for "${eventTitle}" on ${date}: ${venue ?? "TBA"}${address ? ` - ${address}` : ""}. Please plan your travel accordingly.`,
  },
  {
    id: "schedule_reminder",
    label: "Schedule reminder",
    text: (eventTitle: string, date: string) =>
      `Schedule update for "${eventTitle}" on ${date}: Please check the event page for the latest timing and running order.`,
  },
  {
    id: "last_call",
    label: "Last call / registration confirmation",
    text: (eventTitle: string, date: string) =>
      `Last call for "${eventTitle}" on ${date}! Registrations close soon. Confirm your spot now if you haven't already.`,
  },
  {
    id: "bring_id_music",
    label: "Bring ID & music reminder",
    text: (eventTitle: string, date: string) =>
      `Important for "${eventTitle}" on ${date}: Please bring a valid photo ID and your music files (USB/phone) for the competition.`,
  },
  {
    id: "roster_confirmation",
    label: "Team roster confirmation",
    text: (eventTitle: string, teamName: string, members: string[]) =>
      `Team "${teamName}" confirmed for "${eventTitle}". Members: ${members.join(", ")}. Please ensure all members have accepted their invitations.`,
  },
];

function buildTemplateMessage(templateId: string, registration: RegistrationRow, event: EventWithRelations) {
  const template = MESSAGE_TEMPLATES.find((t) => t.id === templateId);
  if (!template) return "";
  const eventDate = event.startsAt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const teamMembers = registration.members?.map((m) => m.user.name ?? "").filter(Boolean) ?? [];
  switch (templateId) {
    case "event_reminder":
    case "checkin_reminder":
      return (template.text as (title: string, date: string, venue: string | null, city: string | null) => string)(event.title, eventDate, event.venue, event.city);
    case "schedule_reminder":
    case "last_call":
    case "bring_id_music":
      return (template.text as (title: string, date: string) => string)(event.title, eventDate);
    case "payment_reminder":
      return (template.text as (title: string, amount?: number, currency?: string) => string)(event.title, registration.entryFee ?? undefined, registration.entryCurrency ?? undefined);
    case "venue_details":
      return (template.text as (title: string, date: string, venue: string | null, address: string | null) => string)(event.title, eventDate, event.venue, event.googleMapsUrl);
    case "roster_confirmation":
      return (template.text as (title: string, teamName: string, members: string[]) => string)(event.title, registration.teamName ?? registration.user.name ?? "Team", teamMembers);
    default:
      return "";
  }
}

function whatsappURLFor(phone: string | null | undefined, message: string): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^0-9]/g, "");
  if (!cleaned) return null;
  return `https://wa.me/${cleaned}?text=${encodeURIComponent(message)}`;
}

function RegistrationsTab({ event }: { event: EventWithRelations }) {
  const [categoryId, setCategoryId] = useState(event.categories[0]?.id ?? "");
  const [registrations, setRegistrations] = useState<RegistrationRow[]>([]);
  const [loading, setLoading] = useState(event.categories.length > 0);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTemplateId, setBulkTemplateId] = useState("");
  const [bulkMessage, setBulkMessage] = useState("");
  const [dragArmedId, setDragArmedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const busyDepthRef = useRef(0);

  const beginBusy = useCallback(() => {
    busyDepthRef.current += 1;
  }, []);

  const endBusy = useCallback(() => {
    busyDepthRef.current = Math.max(0, busyDepthRef.current - 1);
  }, []);

  useEffect(() => {
    if (!categoryId) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/events/${event.id}/registrations?categoryId=${categoryId}`);
        if (!res.ok) {
          if (!cancelled) setError(await responseError(res, "Failed to load registrations."));
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          setRegistrations(Array.isArray(data) ? data : []);
          setError("");
        }
      } catch {
        if (!cancelled) setError("Network error. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [categoryId, event.id]);

  useEffect(() => {
    if (!categoryId) return;
    let cancelled = false;
    const load = async () => {
      if (busyDepthRef.current > 0) return;
      try {
        const res = await fetch(`/api/events/${event.id}/registrations?categoryId=${categoryId}`);
        if (!res.ok) {
          if (!cancelled) setError(await responseError(res, "Failed to refresh registrations."));
          return;
        }
        const data = await res.json();
        if (!cancelled && busyDepthRef.current === 0 && Array.isArray(data)) {
          setRegistrations(data);
          setError("");
        }
      } catch {
        if (!cancelled) setError("Network error. Please try again.");
      }
    };
    const interval = window.setInterval(() => void load(), 5000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [categoryId, event.id]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/events/${event.id}/registrations?categoryId=${categoryId}`);
      if (!res.ok) {
        setError(await responseError(res, "Failed to refresh registrations."));
        return;
      }
      const data = await res.json();
      setRegistrations(Array.isArray(data) ? data : []);
      setError("");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleDownload() {
    setExporting(true);
    setError("");
    try {
      const res = await fetch(`/api/events/${event.id}/registrations/export`);
      if (!res.ok) {
        setError(await responseError(res, "Failed to download registrations."));
        return;
      }
      const payload = (await res.json()) as { rows: RegistrationRosterRow[] };
      downloadRosterXlsx(payload.rows ?? [], event.slug);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  const serialById = new Map(registrations.map((reg, index) => [reg.id, index + 1]));
  const searchActive = searchQuery.trim().length > 0;

  async function reorderRegistrations(fromId: string, toId: string) {
    const fromIndex = registrations.findIndex((r) => r.id === fromId);
    const toIndex = registrations.findIndex((r) => r.id === toId);
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;

    const previous = registrations;
    const next = [...registrations];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    beginBusy();
    setReordering(true);
    setRegistrations(next);
    setError("");
    try {
      const res = await fetch(`/api/events/${event.id}/registrations/reorder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId, registrationIds: next.map((r) => r.id) }),
      });
      if (!res.ok) {
        setRegistrations(previous);
        setError(await responseError(res, "Could not save the new order. Please try again."));
        return;
      }
      setRegistrations(next.map((reg, index) => ({ ...reg, callOrder: index + 1 })));
    } catch {
      setRegistrations(previous);
      setError("Network error. Could not save the new order.");
    } finally {
      setReordering(false);
      endBusy();
    }
  }

  function handleRowDragStart(e: DragEvent<HTMLTableRowElement>, id: string) {
    if (searchActive || reordering) {
      e.preventDefault();
      return;
    }
    beginBusy();
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
    setDraggingId(id);
  }

  function handleRowDragOver(e: DragEvent<HTMLTableRowElement>, id: string) {
    if (!draggingId || draggingId === id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverId(id);
  }

  function handleRowDrop(e: DragEvent<HTMLTableRowElement>, targetId: string) {
    e.preventDefault();
    const fromId = draggingId ?? e.dataTransfer.getData("text/plain");
    setDragOverId(null);
    if (!fromId || fromId === targetId) return;
    void reorderRegistrations(fromId, targetId);
  }

  function handleRowDragEnd() {
    endBusy();
    setDraggingId(null);
    setDragOverId(null);
    setDragArmedId(null);
  }

  const filteredRegistrations = registrations.filter((reg) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const memberNames = reg.members?.map((m) => m.user.name ?? "").join(" ") ?? "";
    const searchText = [
      reg.user.name,
      reg.user.email,
      reg.user.phone,
      reg.teamName,
      reg.choreographerName,
      reg.address,
      reg.auditionCity,
      reg.musicFileName,
      reg.musicFileUrl,
      reg.crew,
      memberNames,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return searchText.includes(q);
  });

  const filteredIds = filteredRegistrations.map((r) => r.id);
  const allFilteredSelected = filteredIds.length > 0 && filteredIds.every((id) => selectedIds.has(id));

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredIds.forEach((id) => next.delete(id));
      } else {
        filteredIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  function sendBulkWhatsApp() {
    const targets = filteredRegistrations.filter((r) => selectedIds.has(r.id));
    const withPhone: { url: string }[] = [];
    const skipped: string[] = [];
    for (const reg of targets) {
      const phone = reg.user.whatsappNumber ?? reg.members?.find((m) => m.role === "CAPTAIN")?.user.whatsappNumber ?? null;
      const message = bulkMessage.trim() || buildTemplateMessage(bulkTemplateId, reg, event);
      const url = whatsappURLFor(phone, message);
      if (url) {
        withPhone.push({ url });
      } else {
        skipped.push(reg.teamName ?? reg.user.name ?? reg.user.email ?? reg.user.phone ?? "Unnamed");
      }
    }
    if (withPhone.length === 0) {
      alert("None of the selected registrations have a WhatsApp number saved.");
      return;
    }
    const ok = window.confirm(
      `Open WhatsApp chats for ${withPhone.length} registrant(s)?\n\nYour browser will open ${withPhone.length} tab(s). Allow pop-ups for this site, then press Send on each chat.${skipped.length ? `\n\nSkipped (no whatsapp number): ${skipped.join(", ")}` : ""}`,
    );
    if (!ok) return;
    withPhone.forEach((t) => window.open(t.url, "_blank"));
  }

  return (
    <div>
      <div className="mb-lg flex flex-wrap items-center gap-sm">
        <label className="font-mono text-[0.7rem] uppercase text-ink-muted">
          Filter by category
        </label>
        <select
          className="border border-line bg-paper px-md py-sm text-body-sm"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          {event.categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Search name, phone, email, crew, team, members..."
          className="border border-line bg-paper px-md py-sm text-body-sm flex-1 min-w-[200px] max-w-md"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <span className="text-body-sm text-ink-muted">
          ({filteredRegistrations.length} / {registrations.length} registrations)
        </span>
        <span className="font-mono text-[0.65rem] uppercase text-ink-muted">
          {searchActive ? "Clear search to drag order" : reordering ? "Saving order..." : "Drag ⠿ to set calling order"}
        </span>
        {error ? <span className="text-body-sm text-accent">{error}</span> : null}
        <button
          className="ml-auto border border-accent bg-accent px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-paper transition-opacity hover:opacity-80 disabled:cursor-wait disabled:opacity-60"
          disabled={exporting}
          onClick={() => void handleDownload()}
          type="button"
        >
          {exporting ? "Preparing..." : "Download XLSX"}
        </button>
        <button
          className="border border-line px-md py-sm font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted transition-colors hover:border-accent hover:text-accent disabled:cursor-wait disabled:opacity-60"
          disabled={refreshing}
          onClick={() => void handleRefresh()}
          type="button"
        >
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="mb-lg flex flex-wrap items-end gap-md border border-accent/30 bg-accent/5 p-md">
        <label className="flex items-center gap-sm">
          <input
            type="checkbox"
            checked={allFilteredSelected}
            onChange={toggleSelectAll}
            className="border border-line bg-paper"
          />
          <span className="font-mono text-[0.7rem] uppercase text-ink-muted">
            Select all ({filteredRegistrations.length})
          </span>
        </label>
        <label className="flex-1 min-w-[220px]">
          <span className="mb-xs block font-mono text-[0.65rem] uppercase text-ink-muted">WhatsApp template</span>
          <select
            className="w-full border border-line bg-paper px-md py-sm text-body-sm"
            value={bulkTemplateId}
            onChange={(e) => {
              setBulkTemplateId(e.target.value);
              setBulkMessage("");
            }}
          >
            {MESSAGE_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>
        <label className="flex-[2] min-w-[280px]">
          <span className="mb-xs block font-mono text-[0.65rem] uppercase text-ink-muted">
            Custom message (optional, overrides template for everyone)
          </span>
          <textarea
            className="w-full border border-line bg-paper px-md py-sm text-body-sm"
            rows={2}
            value={bulkMessage}
            onChange={(e) => setBulkMessage(e.target.value)}
            placeholder="Type your own message here, or leave empty to use the template"
          />
        </label>
        <button
          className="border border-accent bg-accent px-lg py-sm font-bold uppercase text-paper disabled:cursor-not-allowed disabled:opacity-50"
          type="button"
          disabled={selectedIds.size === 0}
          onClick={sendBulkWhatsApp}
        >
          Send WhatsApp to {selectedIds.size}
        </button>
      </div>

      {loading ? (
        <p className="border border-line p-lg text-ink-muted">Loading...</p>
      ) : registrations.length === 0 ? (
        <p className="border border-line p-lg text-ink-muted">
          No registrations for this category.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border border-line text-body-sm">
            <thead>
              <tr className="border-b border-line bg-paper-soft text-left">
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    className="border border-line bg-paper"
                    aria-label="Select all"
                  />
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted" aria-label="Reorder" />
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  #
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Entry / roster
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Song
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Crew
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Choreographer
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Address
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Age
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  City
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Phone
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Style
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Exp
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Fee
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Payment
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Status
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Seed
                </th>
                <th className="px-md py-sm font-mono text-[0.7rem] uppercase text-ink-muted">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRegistrations.map((reg) => (
                <RegistrationRow
                  key={reg.id}
                  registration={reg}
                  event={event}
                  categoryName={event.categories.find((c) => c.id === categoryId)?.name ?? ""}
                  selected={selectedIds.has(reg.id)}
                  onSelectToggle={() => toggleSelect(reg.id)}
                  serial={serialById.get(reg.id) ?? 1}
                  dragDisabled={searchActive || reordering}
                  dragArmed={dragArmedId === reg.id}
                  dragging={draggingId === reg.id}
                  dropTarget={dragOverId === reg.id}
                  onDragHandleDown={() => setDragArmedId(reg.id)}
                  onDragHandleUp={() => setDragArmedId(null)}
                  onRowDragStart={(e) => handleRowDragStart(e, reg.id)}
                  onRowDragOver={(e) => handleRowDragOver(e, reg.id)}
                  onRowDrop={(e) => handleRowDrop(e, reg.id)}
                  onRowDragEnd={handleRowDragEnd}
                  onUpdate={() => {
                    const url = `/api/events/${event.id}/registrations?categoryId=${categoryId}`;
                    fetch(url)
                      .then(async (r) => {
                        if (!r.ok) {
                          setError(await responseError(r, "Failed to refresh registrations."));
                          return [];
                        }
                        return r.json();
                      })
                      .then((data) => {
                        if (Array.isArray(data)) {
                          setRegistrations(data);
                          setError("");
                        }
                      })
                      .catch(() => {
                        setError("Network error. Please try again.");
                      });
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function RegistrationRow({
  registration,
  event,
  selected = false,
  categoryName,
  serial,
  dragDisabled = false,
  dragArmed = false,
  dragging = false,
  dropTarget = false,
  onDragHandleDown,
  onDragHandleUp,
  onRowDragStart,
  onRowDragOver,
  onRowDrop,
  onRowDragEnd,
  onSelectToggle,
  onUpdate,
}: {
  registration: RegistrationRow;
  event: EventWithRelations;
  selected?: boolean;
  categoryName?: string;
  serial?: number;
  dragDisabled?: boolean;
  dragArmed?: boolean;
  dragging?: boolean;
  dropTarget?: boolean;
  onDragHandleDown?: () => void;
  onDragHandleUp?: () => void;
  onRowDragStart?: (e: DragEvent<HTMLTableRowElement>) => void;
  onRowDragOver?: (e: DragEvent<HTMLTableRowElement>) => void;
  onRowDrop?: (e: DragEvent<HTMLTableRowElement>) => void;
  onRowDragEnd?: () => void;
  onSelectToggle?: () => void;
  onUpdate: () => void;
}) {
  const [seed, setSeed] = useState(registration.seed?.toString() ?? "");
  const [address, setAddress] = useState(registration.address ?? "");
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [showMessage, setShowMessage] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [customMessage, setCustomMessage] = useState("");
  const [showEdit, setShowEdit] = useState(false);
  const [editFields, setEditFields] = useState({
    name: registration.user.name ?? "",
    phone: displayPhone(registration.user.phone) ?? "",
    whatsappNumber: registration.user.whatsappNumber ?? "",
    teamName: registration.teamName ?? "",
    choreographerName: registration.choreographerName ?? "",
    age: registration.age?.toString() ?? "",
    auditionCity: registration.auditionCity ?? "",
    address: registration.address ?? "",
    style: registration.style ?? "",
    experience: registration.experience ?? "",
  });

  const captainPhone = registration.user.whatsappNumber ?? registration.members?.find((m) => m.role === "CAPTAIN")?.user.whatsappNumber ?? null;
  const contactPhone = registration.user.phone ?? registration.user.whatsappNumber ?? captainPhone;
  const callHref = contactPhone ? `tel:${contactPhone.replace(/[^0-9+]/g, "")}` : null;
  const waHref = captainPhone ? `https://wa.me/${captainPhone.replace(/[^0-9]/g, "")}` : null;

  function handleTemplateChange(templateId: string) {
    setSelectedTemplateId(templateId);
    setCustomMessage(buildTemplateMessage(templateId, registration, event));
  }

  function openWhatsApp() {
    if (!captainPhone) return;
    const url = whatsappURLFor(captainPhone, customMessage);
    if (!url) return;
    window.open(url, "_blank");
  }

  async function patchRegistration(body: Record<string, unknown>) {
    setUpdating(true);
    setError("");
    let ok = false;
    try {
      const res = await fetch(`/api/registrations/${registration.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setError(errBody?.error ?? "Action failed. Please try again.");
      } else {
        ok = true;
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setUpdating(false);
      onUpdate();
    }
    return ok;
  }

  async function handlePaid() {
    await patchRegistration({ paid: true });
  }

  async function handleWithdraw() {
    await patchRegistration({ status: "WITHDRAWN" });
  }

  async function handleSeed() {
    await patchRegistration({ seed: seed ? Number(seed) : null });
  }

  async function handleAddress() {
    const nextAddress = address.trim() || null;
    if (nextAddress === (registration.address ?? null)) return;
    await patchRegistration({ address: nextAddress });
  }

  function toggleEdit() {
    if (!showEdit) {
      setEditFields({
        name: registration.user.name ?? "",
        phone: displayPhone(registration.user.phone) ?? "",
        whatsappNumber: registration.user.whatsappNumber ?? "",
        teamName: registration.teamName ?? "",
        choreographerName: registration.choreographerName ?? "",
        age: registration.age?.toString() ?? "",
        auditionCity: registration.auditionCity ?? "",
        address: registration.address ?? "",
        style: registration.style ?? "",
        experience: registration.experience ?? "",
      });
    }
    setError("");
    setShowEdit((v) => !v);
  }

  async function handleSaveDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = editFields.name.trim();
    if (!name) {
      setError("Artist name is required.");
      return;
    }
    const ageRaw = editFields.age.trim();
    const age = ageRaw ? Number(ageRaw) : null;
    if (ageRaw && (!Number.isInteger(age) || age === null || age < 1 || age > 120)) {
      setError("Age must be a number between 1 and 120.");
      return;
    }
    const nextAddress = editFields.address.trim();
    const ok = await patchRegistration({
      user: {
        name,
        phone: editFields.phone.trim() || null,
        whatsappNumber: editFields.whatsappNumber.trim() || null,
      },
      teamName: editFields.teamName.trim() || null,
      choreographerName: editFields.choreographerName.trim() || null,
      age,
      auditionCity: editFields.auditionCity.trim() || null,
      address: nextAddress || null,
      style: editFields.style.trim() || null,
      experience: editFields.experience.trim() || null,
    });
    if (ok) {
      setAddress(nextAddress);
      setShowEdit(false);
    }
  }

  async function handleDelete() {
    const label = registration.teamName ?? registration.user.name ?? "this artist";
    const ok = window.confirm(
      `Delete ${label}'s registration for ${categoryName ?? "this category"}?\n\nThis permanently removes the entry from the event and from the artist's profile — payment and roster included. This cannot be undone.`,
    );
    if (!ok) return;
    setUpdating(true);
    setError("");
    try {
      const res = await fetch(`/api/registrations/${registration.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setError(errBody?.error ?? "Delete failed. Please try again.");
        return;
      }
    } catch {
      setError("Network error. Please try again.");
      return;
    } finally {
      setUpdating(false);
    }
    onUpdate();
  }

  return (
    <>
    <tr
      className={`border-b border-line hover:bg-paper-soft ${dragging ? "opacity-50" : ""} ${dropTarget ? "border-t-2 border-t-accent" : ""}`}
      draggable={dragArmed && !dragDisabled}
      onDragStart={onRowDragStart}
      onDragOver={onRowDragOver}
      onDrop={onRowDrop}
      onDragEnd={onRowDragEnd}
    >
      {onSelectToggle && (
        <td className="px-md py-sm">
          <input
            type="checkbox"
            checked={selected}
            onChange={onSelectToggle}
            className="border border-line bg-paper"
            aria-label="Select registration"
          />
        </td>
      )}
        <td className="px-md py-sm">
          <span
            className={`select-none font-mono text-body-sm ${dragDisabled ? "text-ink-muted/40" : "cursor-grab text-ink-muted hover:text-accent"}`}
            title={dragDisabled ? "Clear search to reorder" : "Drag to reorder"}
            onMouseDown={() => { if (!dragDisabled) onDragHandleDown?.(); }}
            onMouseUp={() => onDragHandleUp?.()}
          >
            ⠿
          </span>
        </td>
        <td className="px-md py-sm font-mono text-body-sm text-ink-muted">
          {serial ?? "—"}
        </td>
        <td className="px-md py-sm">
          <p className="font-bold uppercase">{registration.teamName ?? registration.user.name ?? "—"}</p>
          {registration.members && registration.members.length > 0 ? (
            <p className="mt-xs max-w-64 text-[0.7rem] text-ink-muted">
              {registration.members.map((member) => `${member.user.name ?? member.user.username ?? "Unnamed"} (${member.status.toLowerCase()})`).join(" · ")}
            </p>
          ) : <p className="mt-xs text-[0.7rem] text-ink-muted">{registration.user.email ?? registration.user.phone ?? ""}</p>}
        </td>
        <td className="px-md py-sm">
          {registration.musicFileUrl ? (
            <a
              className="block max-w-48 break-words text-[0.7rem] text-accent underline hover:opacity-80"
              href={registration.musicFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={registration.musicFileUrl}
            >
              {registration.musicFileName ?? "Open song"}
            </a>
          ) : (
            <span className="text-ink-muted">{registration.musicFileName ?? "—"}</span>
          )}
        </td>
        <td className="px-md py-sm">{registration.crew ?? "—"}</td>
        <td className="px-md py-sm">{registration.choreographerName ?? "—"}</td>
        <td className="px-md py-sm">
          <input
            className="w-48 border border-line bg-paper px-sm py-xs text-body-sm"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onBlur={() => void handleAddress()}
            placeholder="Add address"
            maxLength={240}
            aria-label={`Address for ${registration.teamName ?? registration.user.name ?? "artist"}`}
            disabled={updating}
          />
        </td>
        <td className="px-md py-sm">{registration.age ?? "—"}</td>
        <td className="px-md py-sm">{registration.auditionCity ?? "—"}</td>
        <td className="px-md py-sm">
          {contactPhone ? (
            <div className="flex flex-col gap-xs">
              <a className="font-mono text-[0.7rem] text-accent hover:underline" href={callHref ?? "#"}>
                {contactPhone}
              </a>
              {waHref ? (
                <a
                  className="font-mono text-[0.6rem] uppercase text-ink-muted hover:text-accent"
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
              ) : null}
            </div>
          ) : (
            "—"
          )}
        </td>
       <td className="px-md py-sm">{registration.style ?? "—"}</td>
       <td className="px-md py-sm">{registration.experience ?? "—"}</td>
       <td className="px-md py-sm font-mono text-[0.7rem] uppercase">
         {registration.entryFee && registration.entryFee > 0
           ? `${registration.entryCurrency === "INR" ? "₹" : `${registration.entryCurrency} `}${registration.entryFee}`
           : "Free"}
       </td>
       <td className="px-md py-sm">
         {registration.paid ? (
           <span className="font-mono text-[0.7rem] uppercase text-accent">
             Paid
           </span>
         ) : registration.paidClaimedAt ? (
           <span className="border border-accent px-sm py-xs font-mono text-[0.7rem] uppercase text-accent">
             Claims paid
           </span>
         ) : (
           <span className="font-mono text-[0.7rem] uppercase text-ink-muted">
             —
           </span>
         )}
       </td>
       <td className="px-md py-sm">
         <span
           className={`font-mono text-[0.7rem] uppercase ${
             registration.status === "CONFIRMED"
               ? "text-accent"
               : registration.status === "WITHDRAWN"
                 ? "text-ink-muted"
                 : ""
           }`}
         >
           {registration.status}
         </span>
       </td>
       <td className="px-md py-sm">
         <div className="flex items-center gap-xs">
           <input
             className="w-16 border border-line bg-paper px-sm py-xs text-body-sm"
             type="number"
             value={seed}
             onChange={(e) => setSeed(e.target.value)}
             onBlur={handleSeed}
             min={1}
           />
         </div>
       </td>
       <td className="px-md py-sm">
         <div className="flex flex-col gap-xs">
           <div className="flex gap-xs">
              <button
                className={`border border-accent px-sm py-xs text-[0.7rem] font-bold uppercase disabled:opacity-60 ${
                  registration.paidClaimedAt && !registration.paid
                    ? "bg-accent text-paper hover:bg-accent/80"
                    : "text-accent hover:bg-accent hover:text-paper"
                }`}
                disabled={updating || registration.paid || registration.status === "WITHDRAWN"}
                onClick={() => void handlePaid()}
                type="button"
              >
                {registration.paid ? "Paid" : registration.paidClaimedAt ? "Verify payment" : "Mark paid"}
              </button>
              <button
                className="border border-line px-sm py-xs text-[0.7rem] font-bold uppercase text-ink-muted hover:border-accent disabled:opacity-60"
                disabled={updating || registration.status === "WITHDRAWN"}
                onClick={() => void handleWithdraw()}
                type="button"
              >
                Reject
              </button>
              <button
                className="border border-accent bg-accent px-sm py-xs text-[0.7rem] font-bold uppercase text-paper hover:border-accent/80 hover:bg-accent/80 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={updating}
                onClick={() => void handleDelete()}
                type="button"
              >
                Delete
              </button>
           </div>
           {error ? <span className="text-[0.65rem] uppercase text-accent">{error}</span> : null}
           <div className="flex flex-col gap-xs mt-xs">
              <button
                type="button"
                className="border border-line px-sm py-xs text-[0.7rem] font-bold uppercase text-ink-muted hover:border-accent hover:text-accent"
                onClick={toggleEdit}
              >
                {showEdit ? "Hide details" : "Edit details"}
              </button>
              <button
                type="button"
                className="border border-line px-sm py-xs text-[0.7rem] font-bold uppercase text-ink-muted hover:border-accent hover:text-accent"
                onClick={() => setShowMessage((v) => !v)}
              >
                {showMessage ? "Hide message" : "Message artist"}
              </button>
             {showMessage && (
               <div className="flex flex-col gap-xs px-xs">
                 <select
                   className="border border-line bg-paper px-sm py-xs text-[0.7rem] text-ink"
                   value={selectedTemplateId}
                   onChange={(e) => handleTemplateChange(e.target.value)}
                 >
                   <option value="">Select a template...</option>
                   {MESSAGE_TEMPLATES.map((t) => (
                     <option key={t.id} value={t.id}>{t.label}</option>
                   ))}
                 </select>
                 <textarea
                   className="border border-line bg-paper px-sm py-xs text-[0.7rem] text-ink min-h-[60px] max-h-[120px] resize-y"
                   value={customMessage}
                   onChange={(e) => setCustomMessage(e.target.value)}
                   placeholder="Edit message before sending..."
                 />
                 <button
                   type="button"
                   className="border border-accent bg-accent px-sm py-xs text-[0.7rem] font-bold uppercase text-paper hover:opacity-90 disabled:opacity-60"
                   disabled={!captainPhone || !customMessage.trim()}
                   onClick={openWhatsApp}
                 >
                   {captainPhone ? "Open WhatsApp" : "No WhatsApp number"}
                 </button>
               </div>
             )}
           </div>
          </div>
        </td>
      </tr>
      {showEdit ? (
        <tr className="border-b border-line bg-paper-soft">
          <td colSpan={onSelectToggle ? 16 : 15} className="px-md py-md">
            <form onSubmit={(e) => void handleSaveDetails(e)} className="space-y-sm">
              <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-accent">Edit registered artist details</p>
              <div className="grid gap-sm sm:grid-cols-2 lg:grid-cols-5">
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  Artist name
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" value={editFields.name} onChange={(e) => setEditFields((f) => ({ ...f, name: e.target.value }))} maxLength={120} required />
                </label>
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  Phone number
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" value={editFields.phone} onChange={(e) => setEditFields((f) => ({ ...f, phone: e.target.value }))} placeholder="10-digit mobile number" inputMode="tel" maxLength={16} />
                </label>
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  WhatsApp number
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" value={editFields.whatsappNumber} onChange={(e) => setEditFields((f) => ({ ...f, whatsappNumber: e.target.value }))} placeholder="Optional" maxLength={20} />
                </label>
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  Team / crew name
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" value={editFields.teamName} onChange={(e) => setEditFields((f) => ({ ...f, teamName: e.target.value }))} maxLength={120} />
                </label>
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  Choreographer name
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" value={editFields.choreographerName} onChange={(e) => setEditFields((f) => ({ ...f, choreographerName: e.target.value }))} maxLength={120} />
                </label>
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  Age
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" type="number" min={1} max={120} value={editFields.age} onChange={(e) => setEditFields((f) => ({ ...f, age: e.target.value }))} />
                </label>
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  City
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" value={editFields.auditionCity} onChange={(e) => setEditFields((f) => ({ ...f, auditionCity: e.target.value }))} maxLength={120} />
                </label>
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  Address
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" value={editFields.address} onChange={(e) => setEditFields((f) => ({ ...f, address: e.target.value }))} maxLength={240} />
                </label>
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  Style
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" value={editFields.style} onChange={(e) => setEditFields((f) => ({ ...f, style: e.target.value }))} maxLength={80} />
                </label>
                <label className="flex flex-col gap-xs text-[0.7rem] uppercase text-ink-muted">
                  Experience
                  <input className="border border-line bg-paper px-sm py-xs text-body-sm text-ink" value={editFields.experience} onChange={(e) => setEditFields((f) => ({ ...f, experience: e.target.value }))} maxLength={50} />
                </label>
              </div>
              <div className="flex items-center gap-sm">
                <button
                  type="submit"
                  disabled={updating}
                  className="border border-accent bg-accent px-md py-xs text-[0.7rem] font-bold uppercase text-paper hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {updating ? "Saving…" : "Save details"}
                </button>
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => setShowEdit(false)}
                  className="border border-line px-md py-xs text-[0.7rem] font-bold uppercase text-ink-muted hover:border-accent hover:text-accent"
                >
                  Cancel
                </button>
                {error ? <span className="text-[0.65rem] uppercase text-accent">{error}</span> : null}
              </div>
            </form>
          </td>
        </tr>
      ) : null}
    </>
  );
}

function PrizesTab({
  event,
  refresh,
}: {
  event: EventWithRelations;
  refresh: () => void;
}) {
  return (
    <div className="space-y-xl">
      {event.categories.map((category) => (
        <PrizePoolSection
          key={category.id}
          category={category}
          refresh={refresh}
        />
      ))}
    </div>
  );
}

type DistributionEntry = { rank: number; label: string; percentage: number };

function normalizeDistribution(raw: unknown): DistributionEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry: Record<string, unknown>) => ({
      rank: Number(entry.rank) || 0,
      label: String(entry.label ?? ""),
      percentage: Number(entry.percentage ?? entry.pct ?? 0) || 0,
    }))
    .filter((entry) => entry.rank > 0);
}

function PrizePoolSection({
  category,
  refresh,
}: {
  category: Category;
  refresh: () => void;
}) {
  const initialDistribution: DistributionEntry[] = normalizeDistribution(
    category.prizePool?.distribution,
  );
  const [totalAmount, setTotalAmount] = useState(
    category.prizePool?.totalAmount?.toString() ?? "",
  );
  const [currency, setCurrency] = useState(category.prizePool?.currency ?? "USD");
  const [distribution, setDistribution] =
    useState<DistributionEntry[]>(initialDistribution);
  const [isPaid, setIsPaid] = useState(category.prizePool?.isPaid ?? false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const sum = distribution.reduce((s, d) => s + d.percentage, 0);
  const valid = sum === 100 || distribution.length === 0;

  function addEntry() {
    const nextRank = distribution.length + 1;
    const label =
      nextRank === 1
        ? "1st place"
        : nextRank === 2
          ? "2nd place"
          : nextRank === 3
            ? "3rd place"
            : `${nextRank}th place`;
    setDistribution([...distribution, { rank: nextRank, label, percentage: 0 }]);
  }

  function updateEntry(index: number, field: keyof DistributionEntry, value: string) {
    setDistribution((prev) =>
      prev.map((d, i) =>
        i === index ? { ...d, [field]: field === "percentage" ? Number(value) || 0 : value } : d,
      ),
    );
  }

  function removeEntry(index: number) {
    setDistribution((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave() {
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(`/api/categories/${category.id}/prize-pool`, {
        method: category.prizePool ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          totalAmount: Math.round(Number(totalAmount)),
          currency,
          distribution,
          isPaid,
        }),
      });
      if (!res.ok) {
        setError(await responseError(res, "Failed to save prize pool"));
        return;
      }
      const saved = (await res.json()) as {
        totalAmount?: number;
        currency?: string;
        distribution?: DistributionEntry[];
        isPaid?: boolean;
      };
      setTotalAmount(saved.totalAmount != null ? String(saved.totalAmount) : "");
      setCurrency(saved.currency ?? "USD");
      setDistribution(Array.isArray(saved.distribution) ? saved.distribution : []);
      setIsPaid(Boolean(saved.isPaid));
      refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="border border-line p-lg">
      <p className="font-display text-title-md uppercase">{category.name}</p>
      {!category.prizePool && (
        <p className="mt-sm text-body-sm text-ink-muted">No prize set</p>
      )}

      <div className="mt-lg grid gap-md md:grid-cols-2">
        <div>
          <label className="font-mono text-[0.7rem] uppercase text-ink-muted">
            Total amount
          </label>
          <input
            className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
            type="number"
            min={0}
            value={totalAmount}
            onChange={(e) => setTotalAmount(e.target.value)}
            placeholder="1000"
          />
        </div>
        <div>
          <label className="font-mono text-[0.7rem] uppercase text-ink-muted">
            Currency
          </label>
          <input
            className="mt-xs w-full border border-line bg-paper px-md py-sm text-body-sm"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            placeholder="USD"
          />
        </div>
      </div>

      <div className="mt-lg">
        <label className="flex items-center gap-sm font-mono text-[0.7rem] uppercase text-ink-muted">
          <input
            type="checkbox"
            checked={isPaid}
            onChange={(e) => setIsPaid(e.target.checked)}
            className="border border-line bg-paper"
          />
          Paid
        </label>
      </div>

      <div className="mt-lg">
        <p className="font-mono text-[0.7rem] uppercase text-ink-muted">
          Distribution
        </p>
        {distribution.length === 0 && (
          <p className="mt-sm text-body-sm text-ink-muted">
            No distribution entries.
          </p>
        )}
        <div className="mt-sm space-y-sm">
          {distribution.map((entry, i) => (
            <div
              key={i}
              className="flex flex-wrap items-center gap-sm border border-line bg-paper-soft px-md py-sm"
            >
              <span className="font-mono text-[0.7rem] text-ink-muted">
                #{entry.rank}
              </span>
              <input
                className="border border-line bg-paper px-sm py-xs text-body-sm"
                value={entry.label}
                onChange={(e) => updateEntry(i, "label", e.target.value)}
                placeholder="Label"
              />
              <input
                className="w-20 border border-line bg-paper px-sm py-xs text-body-sm"
                type="number"
                min={0}
                max={100}
                value={entry.percentage || ""}
                onChange={(e) => updateEntry(i, "percentage", e.target.value)}
                placeholder="%"
              />
              <span className="text-body-sm text-ink-muted">%</span>
              <button
                className="border border-line px-sm py-xs text-[0.7rem] font-bold uppercase text-accent hover:border-accent"
                onClick={() => removeEntry(i)}
                type="button"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <div className="mt-sm flex flex-wrap items-center gap-sm">
          <button
            className="border border-line px-md py-sm text-body-sm font-bold uppercase hover:border-accent"
            onClick={addEntry}
            type="button"
          >
            + Add rank
          </button>
          {distribution.length > 0 && (
            <span
              className={`font-mono text-body-sm ${sum === 100 ? "text-accent" : "text-ink-muted"}`}
            >
              {sum}%{distribution.length > 0 && sum !== 100 ? " (needs 100%)" : ""}
            </span>
          )}
        </div>
      </div>

      {error && <p className="mt-md text-body-sm text-accent">{error}</p>}
      <button
        className="mt-lg border border-accent bg-accent px-lg py-sm font-bold uppercase text-paper disabled:opacity-60"
        disabled={submitting || !valid || !totalAmount}
        onClick={handleSave}
        type="button"
      >
        {submitting ? "Saving..." : category.prizePool ? "Update prize pool" : "Create prize pool"}
      </button>
    </div>
  );
}

type BracketLane = { seed: number | null; teamName: string | null; user: { name: string | null }; members: { user: { name: string | null; username: string | null } }[] } | null;

type BracketMatch = {
  id: string;
  round: number;
  position: number;
  status: string;
  winnerLocked: boolean;
  nextMatchId: string | null;
  matchSize?: number;
  winnerCount?: number;
  competitorA: BracketLane;
  competitorB: BracketLane;
  competitorC?: BracketLane;
  competitorAId: string | null;
  competitorBId: string | null;
  competitorCId?: string | null;
  winnerId: string | null;
  runnerUpId?: string | null;
  scoreA: number;
  scoreB: number;
  scoreC?: number;
  scores: {
    judgeSlotId: string;
    winnerCorner: string | null;
    scoreA: number;
    scoreB: number;
    scoreAMusicality: number | null;
    judgeSlot: { id: string; name: string | null; code: string };
  }[];
};

function ThreeWayDecider({
  match,
  labelA,
  labelB,
  labelC,
  leading,
  complete,
  busy,
  canSetMode,
  onSetMode,
  onRun,
}: {
  match: BracketMatch;
  labelA: string;
  labelB: string;
  labelC: string;
  leading: string | null;
  complete: boolean;
  busy: boolean;
  canSetMode: boolean;
  onSetMode: (winnerCount: 1 | 2) => void;
  onRun: (body: { winnerId: string | null; runnerUpId?: string | null }) => void;
}) {
  const isThreeWay = (match.matchSize ?? 2) === 3 || match.competitorCId != null;
  const needsTwo = isThreeWay && (match.winnerCount ?? 1) === 2;
  const [checked, setChecked] = useState<string[]>(() =>
    [match.winnerId, match.runnerUpId ?? null].filter((id): id is string => Boolean(id)),
  );

  const lanes = [
    { id: match.competitorAId, label: labelA, cls: "border-accent text-accent" },
    { id: match.competitorBId, label: labelB, cls: "border-[#2980FF] text-[#2980FF]" },
    ...(isThreeWay ? [{ id: match.competitorCId ?? null, label: labelC, cls: "border-success text-success" }] : []),
  ];

  function toggle(id: string) {
    setChecked((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return prev;
      return [...prev, id];
    });
  }

  return (
    <div className="mt-sm flex flex-wrap items-center justify-center gap-sm">
      {canSetMode ? (
        <div className="flex w-full items-center justify-center gap-sm">
          <span className="font-mono text-[0.65rem] uppercase text-ink-muted">Advance:</span>
          {([1, 2] as const).map((n) => {
            const active = (match.winnerCount ?? 1) === n;
            return (
              <button
                key={n}
                type="button"
                disabled={busy}
                onClick={() => onSetMode(n)}
                className={`border px-md py-xs text-body-sm font-bold uppercase disabled:opacity-60 ${
                  active
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-line text-ink-muted hover:border-accent hover:text-accent"
                }`}
              >
                {n === 1 ? "1 winner" : "2 winners"}
              </button>
            );
          })}
        </div>
      ) : null}

      {leading ? (
        <span className="w-full text-center font-mono text-[0.65rem] uppercase text-ink-muted">
          Panel leans {leading} — {complete ? "pick the corrected winner" : "confirm below"}
        </span>
      ) : null}

      {needsTwo ? (
        <div className="w-full space-y-xs">
          <p className="text-center font-mono text-[0.65rem] uppercase text-ink-muted">
            Tick 2 entries to advance
          </p>
          {lanes.map((lane) => {
            const order = checked.indexOf(lane.id ?? "");
            const disabled = busy || !lane.id || (checked.length >= 2 && order === -1);
            const tone =
              order === 0
                ? "border-accent text-accent"
                : order === 1
                  ? "border-success text-success"
                  : "border-line text-ink";
            return (
              <label
                key={lane.label}
                className={`flex cursor-pointer items-center gap-sm rounded border px-sm py-1.5 text-body-sm ${tone} ${disabled ? "opacity-60" : ""}`}
              >
                <input
                  type="checkbox"
                  className="border border-line bg-paper"
                  checked={order !== -1}
                  disabled={disabled}
                  onChange={() => lane.id && toggle(lane.id)}
                />
                <span className="min-w-0 flex-1 truncate">{lane.label}</span>
                {order !== -1 ? (
                  <span className="shrink-0 font-mono text-[0.6rem] font-bold uppercase">
                    Winner {order + 1}
                  </span>
                ) : null}
              </label>
            );
          })}
          <button
            type="button"
            disabled={busy || checked.length !== 2}
            onClick={() => onRun({ winnerId: checked[0], runnerUpId: checked[1] })}
            className="w-full border border-accent bg-accent px-md py-xs text-body-sm font-bold uppercase text-paper disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Working..." : "Confirm — advance 2"}
          </button>
        </div>
      ) : (
        lanes.map((lane) => (
          <button
            key={lane.label}
            type="button"
            className={`border px-md py-xs text-body-sm font-bold uppercase disabled:opacity-60 ${lane.cls}`}
            disabled={busy || !lane.id}
            onClick={() => onRun({ winnerId: lane.id, runnerUpId: undefined })}
          >
            Winner: {lane.label}
          </button>
        ))
      )}
    </div>
  );
}

type SurgeryEntry = {
  id: string;
  teamName: string | null;
  seed: number | null;
  status: string;
  user: { name: string | null };
};

function MatchSurgery({
  match,
  entries,
  placedIds,
  onDone,
}: {
  match: BracketMatch;
  entries: SurgeryEntry[];
  placedIds: Set<string>;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [laneA, setLaneA] = useState(match.competitorAId ?? "");
  const [laneB, setLaneB] = useState(match.competitorBId ?? "");
  const [laneC, setLaneC] = useState(match.competitorCId ?? "");
  const [working, setWorking] = useState(false);
  const { toast } = useToast();
  const isThreeWay = (match.matchSize ?? 2) === 3 || match.competitorCId != null;

  if (match.status !== "PENDING") return null;

  async function call(url: string, method: string, body?: unknown, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setWorking(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        toast(await responseError(res, "Action failed"), "error");
        return;
      }
      setOpen(false);
      toast("Match updated", "success");
      onDone();
    } catch {
      toast("Network error. Please try again.", "error");
    } finally {
      setWorking(false);
    }
  }

  const entryLabel = (e: SurgeryEntry) =>
    `${e.seed != null ? `#${e.seed} ` : ""}${e.teamName ?? e.user.name ?? "Unnamed"}${e.status === "WITHDRAWN" ? " (back in on save)" : ""}${placedIds.has(e.id) && e.id !== match.competitorAId && e.id !== match.competitorBId && e.id !== match.competitorCId ? " (placed elsewhere)" : ""}`;

  return (
    <div className="mt-sm border-t border-line pt-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="font-mono text-[0.65rem] uppercase text-ink-muted hover:text-accent"
      >
        {open ? "− Close lane surgery" : "+ Lane surgery (swap / substitute / delete)"}
      </button>
      {open ? (
        <div className="mt-sm space-y-sm rounded border border-line bg-paper p-sm">
          <div className="grid gap-sm sm:grid-cols-3">
            {(
              [
                { key: "A", value: laneA, set: setLaneA },
                { key: "B", value: laneB, set: setLaneB },
                ...(isThreeWay ? [{ key: "C", value: laneC, set: setLaneC }] : []),
              ] as const
            ).map((lane) => (
              <label key={lane.key} className="block">
                <span className="font-mono text-[0.6rem] uppercase text-ink-muted">Lane {lane.key}</span>
                <select
                  value={lane.value}
                  onChange={(e) => lane.set(e.target.value)}
                  className="mt-xs w-full border border-line bg-paper px-sm py-xs text-body-sm"
                >
                  <option value="">— empty —</option>
                  {entries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {entryLabel(e)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-sm">
            <button
              type="button"
              disabled={working}
              onClick={() =>
                void call(`/api/matches/${match.id}/lanes`, "PATCH", {
                  competitorAId: laneA || null,
                  competitorBId: laneB || null,
                  ...(isThreeWay ? { competitorCId: laneC || null } : {}),
                })
              }
              className="border border-accent px-md py-xs text-body-sm font-bold uppercase text-accent disabled:opacity-60"
            >
              {working ? "Saving..." : "Save lanes"}
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => {
                setLaneA(match.competitorBId ?? "");
                setLaneB(match.competitorAId ?? "");
              }}
              className="border border-line px-md py-xs text-body-sm font-bold uppercase text-ink hover:border-accent"
            >
              Swap A↔B
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() =>
                void call(
                  `/api/matches/${match.id}/lanes`,
                  "DELETE",
                  undefined,
                  `Delete M${match.position}? Its lanes return to the pool. This cannot be undone.`,
                )
              }
              className="border border-line px-md py-xs text-body-sm font-bold uppercase text-accent hover:border-accent"
            >
              Delete match
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function VoteVoidList({ match, onDone }: { match: BracketMatch; onDone: () => void }) {
  const [working, setWorking] = useState<string | null>(null);
  const { toast } = useToast();
  const votes = (match.scores ?? []).filter((s) => s.winnerCorner != null);
  if (votes.length === 0 || match.status === "COMPLETE") return null;

  async function voidVote(judgeSlotId: string, judgeName: string) {
    if (!window.confirm(`Void ${judgeName}'s vote on M${match.position}? The tally updates instantly.`)) return;
    setWorking(judgeSlotId);
    try {
      const res = await fetch(`/api/matches/${match.id}/score/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ judgeSlotId }),
      });
      if (!res.ok) {
        toast(await responseError(res, "Failed to void vote"), "error");
        return;
      }
      toast("Vote voided", "success");
      onDone();
    } catch {
      toast("Network error. Please try again.", "error");
    } finally {
      setWorking(null);
    }
  }

  return (
    <div className="mt-sm border-t border-line pt-sm">
      <p className="font-mono text-[0.6rem] uppercase text-ink-muted">Panel votes — void a mistaken/biased vote</p>
      <div className="mt-xs flex flex-wrap gap-sm">
        {votes.map((v) => (
          <span key={v.judgeSlotId} className="inline-flex items-center gap-xs border border-line px-sm py-xs font-mono text-[0.6rem] uppercase text-ink-muted">
            {v.judgeSlot.name ?? v.judgeSlot.code}: {v.winnerCorner}
            <button
              type="button"
              disabled={working === v.judgeSlotId}
              onClick={() => void voidVote(v.judgeSlotId, v.judgeSlot.name ?? v.judgeSlot.code)}
              className="cursor-pointer text-accent hover:underline disabled:opacity-50"
            >
              {working === v.judgeSlotId ? "…" : "void"}
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

function BracketView({
  categoryId,
  eventId,
  phaseLabel,
  advanceCount,
  query = "",
}: {
  categoryId: string;
  eventId: string;
  phaseLabel: string;
  advanceCount: number | null;
  query?: string;
}) {
  const [matches, setMatches] = useState<BracketMatch[]>([]);
  const [entries, setEntries] = useState<SurgeryEntry[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const { toast } = useToast();

  const needle = query.trim().toLowerCase();
  const visibleMatches = needle
    ? matches.filter((match) => {
        const haystack = [
          match.competitorA?.teamName,
          match.competitorA?.user.name,
          match.competitorB?.teamName,
          match.competitorB?.user.name,
          `r${match.round}`,
          `m${match.position}`,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(needle);
      })
    : matches;

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/${eventId}/categories/${categoryId}/bracket`);
      if (!res.ok) {
        setError(await responseError(res, "Failed to load bracket"));
        return;
      }
      const data = await res.json();
      setMatches(Array.isArray(data) ? data : []);
    } catch {
      setError("Action failed");
    } finally {
      setBusy(null);
    }
  }, [categoryId, eventId]);

  const loadEntries = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/${eventId}/registrations?categoryId=${categoryId}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        setEntries(
          data
            .filter((r: { category?: { id: string } }) => !r.category || r.category.id === categoryId)
            .map((r: { id: string; teamName: string | null; seed: number | null; status: string; user: { name: string | null } }) => ({
              id: r.id,
              teamName: r.teamName,
              seed: r.seed,
              status: r.status,
              user: { name: r.user?.name ?? null },
            })),
        );
      }
    } catch {
      // entries power surgery selects; bracket still works without them
    }
  }, [categoryId, eventId]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/events/${eventId}/registrations?categoryId=${categoryId}`)
      .then(async (res) => {
        if (cancelled || !res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data)) return;
        setEntries(
          data
            .filter((r: { category?: { id: string } }) => !r.category || r.category.id === categoryId)
            .map((r: { id: string; teamName: string | null; seed: number | null; status: string; user: { name: string | null } }) => ({
              id: r.id,
              teamName: r.teamName,
              seed: r.seed,
              status: r.status,
              user: { name: r.user?.name ?? null },
            })),
        );
      })
      .catch(() => {
        // entries power surgery selects; bracket still works without them
      });
    return () => {
      cancelled = true;
    };
  }, [categoryId, eventId]);

  const placedIds = new Set(
    matches.flatMap((m) => [m.competitorAId, m.competitorBId, m.competitorCId ?? null]).filter((id): id is string => Boolean(id)),
  );

  async function rebuild(mode: "pending-only" | "full") {
    const kept = mode === "pending-only" ? matches.filter((m) => m.status === "COMPLETE").length : 0;
    const destroyed = mode === "full" ? matches.length : matches.length - kept;
    const votes = matches.reduce((n, m) => n + (m.scores?.length ?? 0), 0);
    if (
      !window.confirm(
        mode === "full"
          ? `FULL regen: destroys all ${destroyed} matches and ${votes} judge votes in this phase, then rebuilds by seed. This cannot be undone. Continue?`
          : `Rebuild keeping results: ${kept} completed match${kept === 1 ? "" : "es"} frozen, ${destroyed} pending rebuilt, new entries seated. Continue?`,
      )
    ) {
      return;
    }
    setBusy("rebuild");
    setError("");
    try {
      const res = await fetch(`/api/events/${eventId}/categories/${categoryId}/bracket/rebuild`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (!res.ok) {
        setError(await responseError(res, "Rebuild failed"));
        return;
      }
      const result = (await res.json()) as { kept: number; rebuilt: number; created: number; byes: number };
      setError("");
      await load();
      await loadEntries();
      setBusy(null);
      toast(`Bracket rebuilt — ${result.kept} kept · ${result.created} new${result.byes ? ` · ${result.byes} bye${result.byes === 1 ? "" : "s"}` : ""}`, "success");
    } catch {
      setError("Rebuild failed");
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    const initial = async () => {
      try {
        const res = await fetch(`/api/events/${eventId}/categories/${categoryId}/bracket`);
        if (!res.ok) {
          setError(await responseError(res, "Failed to load bracket"));
          return;
        }
        const data = await res.json();
        setMatches(Array.isArray(data) ? data : []);
      } catch {
        setError("Network error. Please try again.");
      }
    };
    void initial();
  }, [categoryId, eventId]);

  async function run(matchId: string, url: string, body?: unknown, method: string = "POST") {
    setBusy(matchId);
    setError("");
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        setError(await responseError(res, "Action failed"));
      }
      await load();
    } catch {
      setError("Action failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-lg border-t border-line pt-md">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <p className="font-mono text-[0.7rem] uppercase text-ink-muted mb-md">
          {phaseLabel} bracket matches{advanceCount != null ? ` · ${advanceCount} advance` : ""}
        </p>
        <div className="mb-md flex flex-wrap gap-sm">
          <button
            type="button"
            disabled={busy === "rebuild"}
            onClick={() => void rebuild("pending-only")}
            className="border border-line px-md py-xs font-mono text-[0.65rem] font-bold uppercase text-ink hover:border-accent hover:text-accent disabled:opacity-60"
            title="Freeze completed matches, regenerate the rest, seat new entries"
          >
            {busy === "rebuild" ? "Rebuilding..." : "Rebuild (keep results)"}
          </button>
          <button
            type="button"
            disabled={busy === "rebuild"}
            onClick={() => void rebuild("full")}
            className="border border-line px-md py-xs font-mono text-[0.65rem] font-bold uppercase text-ink-muted hover:border-accent hover:text-accent disabled:opacity-60"
            title="Destroy every match of this phase and regenerate by seed"
          >
            Full regen
          </button>
        </div>
        {error && <p className="mb-md w-full text-body-sm text-accent">{error}</p>}
      </div>
      {needle && visibleMatches.length === 0 ? (
        <p className="mt-sm text-body-sm text-ink-muted">No matches for “{query.trim()}”.</p>
      ) : null}
      {visibleMatches.map(match => {
        const isThreeWay = (match.matchSize ?? 2) === 3 || match.competitorCId != null;
        const ready = match.competitorAId && match.competitorBId && (!isThreeWay || match.competitorCId);
        const locked = match.status === "LOCKED";
        const live = match.status === "LIVE";
        const complete = match.status === "COMPLETE";
        const nameA = match.competitorA?.teamName ?? match.competitorA?.user.name ?? "TBD";
        const nameB = match.competitorB?.teamName ?? match.competitorB?.user.name ?? "TBD";
        const nameC = match.competitorC?.teamName ?? match.competitorC?.user.name ?? "TBD";
        const labelA = match.competitorA?.seed != null ? `#${match.competitorA.seed} · ${nameA}` : nameA;
        const labelB = match.competitorB?.seed != null ? `#${match.competitorB.seed} · ${nameB}` : nameB;
        const labelC = match.competitorC?.seed != null ? `#${match.competitorC.seed} · ${nameC}` : nameC;

        // Battles are decided by judge vote; fall back to the legacy 4-section
        // totals for matches scored before the switch to voting.
        const panelScores = match.scores ?? [];
        const redVotes = panelScores.filter(s => s.winnerCorner === "RED").length;
        const blueVotes = panelScores.filter(s => s.winnerCorner === "BLUE").length;
        const greenVotes = panelScores.filter(s => s.winnerCorner === "GREEN").length;
        const hasVotes = redVotes + blueVotes + greenVotes > 0;
        const legacy = hasVotes ? [] : panelScores.filter(s => s.scoreAMusicality != null);
        const legacyA = legacy.reduce((sum, s) => sum + s.scoreA, 0);
        const legacyB = legacy.reduce((sum, s) => sum + s.scoreB, 0);
        const tallyLabel = hasVotes
          ? `RED ${redVotes} · BLUE ${blueVotes}${isThreeWay ? ` · GREEN ${greenVotes}` : ""}`
          : legacy.length > 0
            ? `SCORED ${legacyA.toFixed(1)} – ${legacyB.toFixed(1)}`
            : "NO VOTES YET";
        const voteCounts = [
          { count: redVotes, label: labelA },
          { count: blueVotes, label: labelB },
          ...(isThreeWay ? [{ count: greenVotes, label: labelC }] : []),
        ];
        const topVotes = Math.max(...voteCounts.map(v => v.count));
        const leading = hasVotes && voteCounts.filter(v => v.count === topVotes).length === 1
          ? voteCounts.find(v => v.count === topVotes)!.label
          : null;
        return (
          <div key={match.id} className="mt-sm border border-line p-md">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <span className="font-mono text-[0.7rem] text-ink-muted">
                R{match.round} M{match.position} / {match.status}
                {isThreeWay ? ` / 3-way · ${match.winnerCount === 2 ? "2 winners" : "1 winner"}` : ""}
                {complete && match.winnerId ? ` / Winner 1: ${match.winnerId === match.competitorAId ? nameA : match.winnerId === match.competitorBId ? nameB : nameC}` : ""}
                {complete && match.runnerUpId ? ` / Winner 2: ${match.runnerUpId === match.competitorAId ? nameA : match.runnerUpId === match.competitorBId ? nameB : nameC}` : ""}
              </span>
              <div className="flex flex-wrap gap-sm">
                {!complete && ready && !live && (
                  <button
                    type="button"
                    className="border border-accent px-md py-xs text-body-sm font-bold uppercase text-accent disabled:opacity-60"
                    disabled={busy === match.id}
                    onClick={() => void run(match.id, `/api/matches/${match.id}/push-live`)}
                  >
                    {busy === match.id ? "Pushing..." : "Push live"}
                  </button>
                )}
                {(live || locked) && (
                  <button
                    type="button"
                    className="border border-line px-md py-xs text-body-sm font-bold uppercase text-ink disabled:opacity-60"
                    disabled={busy === match.id}
                    onClick={() => void run(match.id, `/api/matches/${match.id}/lock`, { locked: !locked })}
                  >
                    {locked ? "Unlock voting" : "Lock voting"}
                  </button>
                )}
                {complete && match.winnerId && (
                  match.winnerLocked ? (
                    <>
                      <span className="border border-accent px-md py-xs text-body-sm font-bold uppercase text-accent">
                        Winner locked
                      </span>
                      <button
                        type="button"
                        className="border border-line px-md py-xs text-body-sm font-bold uppercase text-ink disabled:opacity-60"
                        disabled={busy === match.id}
                        onClick={() => void run(match.id, `/api/matches/${match.id}/winner-lock`, { locked: false })}
                      >
                        {busy === match.id ? "Working..." : "Unlock to edit"}
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="border border-line px-md py-xs text-body-sm font-bold uppercase text-ink-muted">
                        Winner unlocked
                      </span>
                      <button
                        type="button"
                        className="border border-line px-md py-xs text-body-sm font-bold uppercase text-ink disabled:opacity-60"
                        disabled={busy === match.id}
                        onClick={() => void run(match.id, `/api/matches/${match.id}/winner-lock`, { locked: true })}
                      >
                        {busy === match.id ? "Working..." : "Lock winner"}
                      </button>
                    </>
                  )
                )}
              </div>
            </div>
            {!isThreeWay ? (
              <div className="mt-sm grid grid-cols-[1fr_auto_auto_auto_1fr] items-center gap-sm text-body-sm">
                 <span className="break-words text-right">{labelA}</span>
                <span className="font-mono text-[0.7rem] uppercase text-ink-muted">{hasVotes ? redVotes : ""}</span>
                <span className="border border-line px-sm py-xs font-mono text-[0.6rem] uppercase text-ink-muted">vs</span>
                <span className="font-mono text-[0.7rem] uppercase text-ink-muted">{hasVotes ? blueVotes : ""}</span>
                 <span className="break-words">{labelB}</span>
              </div>
            ) : (
              <div className="mt-sm grid gap-sm sm:grid-cols-3">
                {[
                  { corner: "RED", label: labelA, votes: redVotes, color: "text-accent" },
                  { corner: "BLUE", label: labelB, votes: blueVotes, color: "text-[#2980FF]" },
                  { corner: "GREEN", label: labelC, votes: greenVotes, color: "text-success" },
                ].map((lane) => (
                  <div key={lane.corner} className="rounded border border-line px-sm py-xs text-body-sm">
                    <p className={`font-mono text-[0.6rem] uppercase ${lane.color}`}>{lane.corner}</p>
                    <p className="break-words">{lane.label}</p>
                    <p className="font-mono text-[0.65rem] uppercase text-ink-muted">
                      {hasVotes ? `${lane.votes} vote${lane.votes === 1 ? "" : "s"}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-xs font-mono text-[0.65rem] uppercase text-ink-muted">{tallyLabel}</p>
            {ready && (!complete || !match.winnerLocked) && (
              <ThreeWayDecider
                match={match}
                labelA={labelA}
                labelB={labelB}
                labelC={labelC}
                leading={leading}
                complete={complete}
                busy={busy === match.id}
                canSetMode={match.status === "PENDING" && isThreeWay}
                onSetMode={(winnerCount) =>
                  run(match.id, `/api/matches/${match.id}/setup`, { winnerCount }, "PATCH")
                }
                onRun={(body) => run(match.id, `/api/matches/${match.id}/complete`, body)}
              />
            )}
            {match.status !== "PENDING" && ready && (
              <div className="mt-sm flex justify-center">
                <button
                  type="button"
                  disabled={busy === match.id}
                  onClick={() => {
                    if (!window.confirm(`Spawn an overtime tiebreak for M${match.position} with the same lanes?`)) return;
                    void run(match.id, `/api/matches/${match.id}/tiebreak`, {});
                  }}
                  className="font-mono text-[0.65rem] uppercase text-ink-muted hover:text-accent disabled:opacity-60"
                >
                  + Overtime tiebreak
                </button>
              </div>
            )}
            <MatchSurgery match={match} entries={entries} placedIds={placedIds} onDone={() => { void load(); void loadEntries(); }} />
            <VoteVoidList match={match} onDone={() => void load()} />
          </div>
        );
      })}
    </div>
  );
}

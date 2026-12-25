import { z } from "zod";
import { isCustomAuditionEvent } from "@/lib/audition-events";

export const BORN_TO_DANCE_CRITERIA = [
  { key: "technique", label: "Technique" },
  { key: "choreography", label: "Choreography" },
  { key: "creativityOriginality", label: "Creativity & Originality" },
  { key: "musicalityRhythm", label: "Musicality & Rhythm" },
  { key: "expressions", label: "Expressions" },
  { key: "stagePresence", label: "Stage Presence" },
  { key: "confidence", label: "Confidence" },
  { key: "overallPerformance", label: "Overall Performance" },
] as const;

export type BornToDanceCriterionKey = (typeof BORN_TO_DANCE_CRITERIA)[number]["key"];
export type BornToDanceCriteria = Record<BornToDanceCriterionKey, number>;
export type BornToDanceDraft = Partial<BornToDanceCriteria>;

export const MAX_CRITERION_SCORE = 5;
export const MAX_JUDGE_SCORE = 40;
export const MAIN_JUDGE_COUNT = 2;
export const MAX_TOTAL_SCORE = 80;
export const CRITERION_VALUES = [0, 1, 2, 3, 4, 5] as const;

export const EMPTY_BORN_TO_DANCE_CRITERIA: BornToDanceCriteria = {
  technique: 0,
  choreography: 0,
  creativityOriginality: 0,
  musicalityRhythm: 0,
  expressions: 0,
  stagePresence: 0,
  confidence: 0,
  overallPerformance: 0,
};

const criterionValue = z.number().int().min(0).max(MAX_CRITERION_SCORE);

export const bornToDanceCriteriaSchema = z.object({
  technique: criterionValue,
  choreography: criterionValue,
  creativityOriginality: criterionValue,
  musicalityRhythm: criterionValue,
  expressions: criterionValue,
  stagePresence: criterionValue,
  confidence: criterionValue,
  overallPerformance: criterionValue,
});

export function isBornToDanceEvent(slug: string | null | undefined): boolean {
  return isCustomAuditionEvent(slug);
}

export function bornToDanceTotal(criteria: BornToDanceDraft | null | undefined): number {
  if (!criteria) return 0;
  return BORN_TO_DANCE_CRITERIA.reduce((sum, criterion) => sum + (criteria[criterion.key] ?? 0), 0);
}

export function isBornToDanceComplete(criteria: BornToDanceDraft | null | undefined): criteria is BornToDanceCriteria {
  if (!criteria) return false;
  return BORN_TO_DANCE_CRITERIA.every((criterion) => {
    const value = criteria[criterion.key];
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_CRITERION_SCORE;
  });
}

export function criteriaFromRecord(record: Record<string, unknown> | null | undefined): BornToDanceCriteria {
  const out = { ...EMPTY_BORN_TO_DANCE_CRITERIA };
  if (!record) return out;
  for (const criterion of BORN_TO_DANCE_CRITERIA) {
    const value = record[criterion.key];
    if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_CRITERION_SCORE) {
      out[criterion.key] = value;
    }
  }
  return out;
}

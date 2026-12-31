// Survey overview scoring (Nick, 2026-12-31): average across ANSWERED
// sections only — skipped sections are excluded, never counted as zero.
// Tiers on the 1-decimal average: 0–3.0 Bad, 3.1–4.5 Good, 4.6–5.0 Great.
export const SURVEY_KEYS = ["overall", "service", "value", "cleanliness", "delivery", "communication", "accuracy"] as const;

export type SurveyTier = "Bad" | "Good" | "Great" | "No rating";

export function surveyAverage(scores: Record<string, unknown>): { average: number | null; answered: number; tier: SurveyTier } {
  const vals = SURVEY_KEYS.map((k) => scores[k]).filter((v): v is number => typeof v === "number" && v >= 1 && v <= 5);
  if (!vals.length) return { average: null, answered: 0, tier: "No rating" };
  const average = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
  const tier: SurveyTier = average <= 3.0 ? "Bad" : average < 4.6 ? "Good" : "Great";
  return { average, answered: vals.length, tier };
}

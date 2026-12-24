export type Bucket = "0-5" | "6-10" | "11+";

export const BUCKET_ORDER: Bucket[] = ["0-5", "6-10", "11+"];

export function bucketForRuns(runs: number): Bucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

export function scorePrediction(predicted: Bucket, actualRuns: number): number {
  const distance = Math.abs(
    BUCKET_ORDER.indexOf(predicted) -
      BUCKET_ORDER.indexOf(bucketForRuns(actualRuns)),
  );
  if (distance === 0) return 10;
  if (distance === 1) return 3;
  return 0;
}

export const TO_DB = {
  "0-5": "ZERO_FIVE",
  "6-10": "SIX_TEN",
  "11+": "ELEVEN_PLUS",
} as const;
export const FROM_DB = {
  ZERO_FIVE: "0-5",
  SIX_TEN: "6-10",
  ELEVEN_PLUS: "11+",
} as const;

const DEFAULT_MODEL = "gemini-3.1-flash-lite";
export const backgroundModel = () =>
  process.env.GEMINI_BACKGROUND_MODEL || "gemini-3.5-flash-lite";
const SAFETY_STOPS = ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST"];

// One plain REST call to Gemini. Returns the reply text, or null when Google's
// own safety filter refused the input. Throws on anything else (no key, HTTP
// error, timeout), so each caller decides on its own fallback.
export async function askGemini(
  system: string,
  prompt: string,
  timeoutMs: number,
  modelOverride?: string,
): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const model = modelOverride || process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );

  // quota used up: fans' requests (no override) try the second model once
  if (res.status === 429 && !modelOverride && model !== backgroundModel()) {
    return askGemini(system, prompt, timeoutMs, backgroundModel());
  }

  if (!res.ok) throw new Error(`Gemini HTTP ${res.status} (model ${model})`);

  const data = (await res.json()) as {
    promptFeedback?: { blockReason?: string };
    candidates?: {
      finishReason?: string;
      content?: { parts?: { text?: string; thought?: boolean }[] };
    }[];
  };
  const candidate = data.candidates?.[0];
  if (
    data.promptFeedback?.blockReason ||
    SAFETY_STOPS.includes(candidate?.finishReason ?? "")
  )
    return null;

  const text = candidate?.content?.parts
    ?.filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!text) throw new Error("Gemini returned no text");
  return text;
}

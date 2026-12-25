export type Moderation = { allowed: true } | { allowed: false; reason: string };

// Day 5 (M5): call the LLM here. Until then every message is allowed.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function moderateMessage(text: string): Promise<Moderation> {
  return { allowed: true };
}

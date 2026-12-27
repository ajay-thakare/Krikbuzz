import { askGemini, backgroundModel } from "../ai/gemini";
import type { BallDto } from "../matches/ball-dto";

const TIMEOUT_MS = 10_000;
const MAX_BATCH = 20;
const BACKOFF_MS = 60_000;

const SYSTEM = `You write live cricket commentary.
For each ball in the JSON input write one lively sentence of at most 18 words.
Use only the facts given for that ball. Never mention scores, totals, records, field positions, shot names or anything else that is not in the data.
runs are runs off the bat, extras are extra runs, and a run out is not the bowler's wicket.
Reply with only a JSON array like [{"seq": 1, "line": "..."}].`;

export type Line = { id: string; seq: number; commentary: string };

// Keeps only usable lines for balls that were actually asked about.
export function parseLines(reply: string, balls: BallDto[]): Line[] {
  const json = reply.slice(reply.indexOf("["), reply.lastIndexOf("]") + 1);
  const items: unknown = JSON.parse(json);
  if (!Array.isArray(items)) return [];
  const wanted = new Map(balls.map((b) => [b.seq, b]));
  const lines: Line[] = [];
  for (const item of items) {
    const ball = wanted.get(item?.seq);
    const text = typeof item?.line === "string" ? item.line.trim() : "";
    if (!ball || !text || text.length > 160 || text.includes("\n")) continue;
    wanted.delete(ball.seq); // one line per ball
    lines.push({ id: ball.id, seq: ball.seq, commentary: text });
  }
  return lines;
}

// Collects balls and sends them to Gemini together, to stay inside the free quota.
// add() returns at once, so the live feed never waits for the AI.
export function createCommentator(opts: {
  publish: (line: Line) => Promise<void>;
  ask?: typeof askGemini;
  everyMs?: number;
}) {
  const { publish, ask = askGemini, everyMs = 30_000 } = opts;
  let queue: BallDto[] = [];
  let timer: NodeJS.Timeout | null = null;
  let busy = false;
  let pausedUntil = 0;

  async function flush() {
    if (timer) clearTimeout(timer);
    timer = null;
    if (busy || queue.length === 0) return;
    const balls = queue;
    queue = [];
    busy = true;
    try {
      const facts = balls.map((b) => ({
        seq: b.seq,
        batter: b.batter,
        bowler: b.bowler,
        runs: b.runs,
        extras: b.extras,
        extraType: b.extraType,
        wicket: b.wicket ? b.wicketType : null,
      }));
      const reply = await ask(
        SYSTEM,
        JSON.stringify(facts),
        TIMEOUT_MS,
        backgroundModel(),
      );
      if (reply)
        for (const line of parseLines(reply, balls)) await publish(line);
    } catch (e) {
      // the template lines stay; wait before trying again, so chat moderation keeps its quota
      pausedUntil = Date.now() + BACKOFF_MS;
      console.warn(
        "[commentary] AI skipped:",
        e instanceof Error ? e.message : e,
      );
    } finally {
      busy = false;
      if (queue.length > 0) schedule();
    }
  }

  function schedule() {
    if (timer || busy) return;
    timer = setTimeout(() => void flush(), everyMs);
    timer.unref();
  }

  return {
    add(ball: BallDto) {
      if (Date.now() < pausedUntil) return;
      queue.push(ball);
      if (queue.length > MAX_BATCH) queue.shift();
      schedule();
    },
    flush,
  };
}

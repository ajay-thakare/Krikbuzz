import { generateBall, newInningsState, seededRandom } from "@/server/simulator/generator";
import { computeScoreboard, isInningsComplete } from "@/server/matches/scoreboard";
import { squadFor } from "@/server/simulator/squads";

const squads = { batting: squadFor("Mumbai Strikers"), bowling: squadFor("Chennai Kings") };
const rand = seededRandom(Number(process.argv[2] ?? 42));
let state = newInningsState();
const balls = [];

while (!isInningsComplete(computeScoreboard(balls), 5)) {
  const { ball, next } = generateBall(state, squads, rand);
  balls.push(ball);
  state = next;
  const sb = computeScoreboard(balls);
  const tag = ball.wicket ? "W" : ball.extraType !== "NONE" ? ball.extraType : String(ball.runs);
  console.log(`${sb.overs.padStart(4)}  ov${ball.overIndex}.${ball.ballInOver}  ${tag.padEnd(7)} ${ball.bowlerName} to ${ball.batterName}  | ${sb.runs}/${sb.wickets} RR ${sb.runRate}`);
}


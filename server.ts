import { handleConnection } from "./src/server/realtime/connection";
import { startSimulator } from "./src/server/simulator/simulator";
import { createServer } from "http";
import next from "next";
import { WebSocketServer } from "ws";
import { hub } from "./src/server/realtime/hub";
import { repairGap } from "@/server/realtime/catchup";
import { createCommentator } from "@/server/commentary/ai";
import prisma from "@/server/db/prisma";
import { latestSummary } from "@/server/summary/service";

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const upgradeHandler = app.getUpgradeHandler();
  const server = createServer((req, res) => {
    handle(req, res);
  });

  const wss = new WebSocketServer({ noServer: true });

  wss.on("connection", (ws, req) => {
    void handleConnection(ws, req);
  });
  hub.startHeartbeat();

  server.on("upgrade", (req, socket, head) => {
    const { pathname } = new URL(req.url!, "http://localhost");
    if (pathname === "/ws") {
      wss.handleUpgrade(req, socket, head, (ws) =>
        wss.emit("connection", ws, req),
      );
    } else {
      // lets Next.js keep its own dev hot-reload socket working
      upgradeHandler(req, socket, head);
    }
  });

  const sim =
    process.env.DISABLE_SIMULATOR !== "true" ? startSimulator("demo") : null;

  server.listen(port, "0.0.0.0", () => {
    console.log(
      `> Ready on http://localhost:${port} (${dev ? "dev" : "production"})`,
    );
  });

  const commentator = createCommentator({
    publish: async ({ id, seq, commentary }) => {
      await prisma.commentary.update({
        where: { ballId: id },
        data: { content: commentary, source: "AI" },
      });
      hub.broadcast("demo", { type: "commentary", id, seq, commentary });
    },
  });

  sim?.onBall((matchId, r) => {
    const b = r.ball;
    const sent = hub.broadcastBall(matchId, b, repairGap);
    hub.broadcast(matchId, {
      type: "scoreboard",
      seq: b.seq,
      innings: b.innings,
      inningsComplete: r.inningsComplete,
      scoreboard: r.scoreboard,
    });
    if (sent > 0) commentator.add(b); // only sm1 watching
    // have the summary ready for the fans who are watching the innings end
    if (sent > 0 && r.inningsComplete) {
      latestSummary(matchId).catch((e) =>
        console.error("[summary]", e.message),
      );
    }
    console.log(
      `[sim] seq=${b.seq} inn=${b.innings} ${b.over}.${b.ball} runs=${b.totalRuns}${b.wicket ? " W" : ""} | ${r.scoreboard.runs}/${r.scoreboard.wickets} -> ${sent} fans`,
    );
  });

  const shutdown = () => {
    hub.closeAll();
    sim?.stop();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
});

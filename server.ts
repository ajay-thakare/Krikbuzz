import { createServer } from "http";
import next from "next";
import { WebSocketServer } from "ws";

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev });
const handle = app.getRequestHandler();


app.prepare().then(() => {
    const upgradeHandler = app.getUpgradeHandler();
    const server = createServer((req, res) => {
        handle(req, res,);
  });

  const wss = new WebSocketServer({ noServer: true });

 wss.on("connection", (ws, req) => {
    const url = new URL(req.url!, "http://localhost");
    const matchId = url.searchParams.get("matchId");
    const since = url.searchParams.get("since");
    console.log(`[ws] connected matchId=${matchId} since=${since}`);
    ws.send(JSON.stringify({ type: "hello", matchId }));
    ws.on("close", () => console.log("[ws] closed"));
});

  server.on("upgrade", (req, socket, head) => {
    const { pathname } = new URL(req.url!, "http://localhost");
    if (pathname === "/ws") {
        wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
    } else {
        // lets Next.js keep its own dev hot-reload socket working
        upgradeHandler(req, socket, head);
    }
});

 server.listen(port, "0.0.0.0", () => {
  console.log(`> Ready on http://0.0.0.0:${port} (${dev ? "dev" : "production"})`);
});
});
import http from "node:http";
import { TikTokLiveConnection, WebcastEvent } from "tiktok-live-connector";

const PORT = Number(process.env.PORT || 3100);
const USERNAME = (process.env.TIKTOK_USERNAME || "nonoba22").replace(/^@/, "");
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const clients = new Set();
const teamByUser = new Map();
let connectionState = "starting";

function send(res, event, payload) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}
function broadcast(event, payload) {
  for (const res of clients) {
    try { send(res, event, payload); } catch { clients.delete(res); }
  }
}
function userKey(data) {
  return String(data?.user?.uniqueId || data?.user?.userId || data?.userId || "anonymous");
}
function giftDiamonds(data) {
  const info = data?.extendedGiftInfo || data?.giftDetails || data?.gift?.extendedGiftInfo || {};
  const base = Number(info.diamond_count ?? info.diamondCount ?? data?.diamondCount ?? data?.diamonds ?? 1);
  const repeat = Number(data?.repeatCount || data?.repeat_count || 1);
  return Math.max(1, base || 1) * Math.max(1, repeat || 1);
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin || "";
  if (ALLOWED_ORIGIN !== "*" && origin !== ALLOWED_ORIGIN) {
    res.writeHead(403); res.end("Origin not allowed"); return;
  }
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (url.pathname === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, username: USERNAME, status: connectionState, viewers: clients.size }));
    return;
  }
  if (url.pathname !== "/events" || req.method !== "GET") {
    res.writeHead(404); res.end("Not found"); return;
  }
  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache, no-transform",
    "connection": "keep-alive",
    "access-control-allow-origin": ALLOWED_ORIGIN,
    "x-accel-buffering": "no"
  });
  res.write(": connected\n\n");
  clients.add(res);
  send(res, "status", { state: connectionState, username: USERNAME });
  const heartbeat = setInterval(() => { try { res.write(": ping\n\n"); } catch {} }, 20000);
  req.on("close", () => { clearInterval(heartbeat); clients.delete(res); });
});

server.listen(PORT, () => console.log(`LIVE bridge listening on :${PORT} for @${USERNAME}`));

async function startTikTok() {
  const connection = new TikTokLiveConnection(USERNAME, { enableExtendedGiftInfo: true });
  connection.on(WebcastEvent.CHAT, data => {
    const text = String(data?.comment || "").trim();
    const lower = text.toLowerCase();
    const team = /^(blue|כחול)$/i.test(lower) ? "A" : /^(purple|סגול)$/i.test(lower) ? "B" : null;
    if (!team) return;
    const user = userKey(data);
    teamByUser.set(user, team);
    broadcast("vote", { team, user, nickname: data?.user?.nickname || user, text, points: 1 });
  });
  connection.on(WebcastEvent.GIFT, data => {
    if (data?.repeatEnd === false || data?.repeat_end === false) return;
    const user = userKey(data);
    const team = teamByUser.get(user);
    if (!team) {
      broadcast("unassignedGift", { user, nickname: data?.user?.nickname || user, gift: data?.giftName || data?.giftDetails?.gift_name || "Gift" });
      return;
    }
    const points = giftDiamonds(data);
    broadcast("gift", { team, user, nickname: data?.user?.nickname || user, gift: data?.giftName || data?.giftDetails?.gift_name || "Gift", diamonds: points, points });
  });
  connection.on(WebcastEvent.LIKE, data => {
    broadcast("like", { nickname: data?.user?.nickname || "Viewer", count: Number(data?.likeCount || data?.count || 1) });
  });
  connection.on("connected", () => { connectionState = "connected"; broadcast("status", { state: connectionState, username: USERNAME }); });
  connection.on("disconnected", () => { connectionState = "disconnected"; broadcast("status", { state: connectionState, username: USERNAME }); });
  connection.on("error", error => { connectionState = "error"; broadcast("status", { state: connectionState, message: String(error?.message || error), username: USERNAME }); });
  try {
    connectionState = "connecting";
    broadcast("status", { state: connectionState, username: USERNAME });
    await connection.connect();
    connectionState = "connected";
    broadcast("status", { state: connectionState, username: USERNAME });
  } catch (error) {
    connectionState = "error";
    console.error("TikTok connection failed:", error);
    broadcast("status", { state: connectionState, message: String(error?.message || error), username: USERNAME });
    setTimeout(startTikTok, 15000);
  }
}
startTikTok();

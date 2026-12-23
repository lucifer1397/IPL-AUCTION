// IPL Auction War Room — self-hosted online auction game.
// Node 18+, built-in modules only. No install step needed.
// Rooms live in server memory: they reset if the host restarts or sleeps.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { PLAYERS } = require("./players");

const PORT = process.env.PORT || 3000;
const LOT_MS = Number(process.env.LOT_MS || 25000);   // bidding time per player
const RTM_MS = Number(process.env.RTM_MS || 6000);    // RTM steal window after a big sale
const BID_EXTEND_MS = 8000;                            // a late bid extends the clock to this
const SQUAD_SIZE = 11;
const MAX_OVERSEAS = 4;
const MIN_RESERVE = 0.2; // crore kept aside per empty squad spot
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;

const byId = Object.fromEntries(PLAYERS.map(p => [p.id, p]));
const rooms = new Map();

const uid = () => crypto.randomBytes(12).toString("hex");
const round2 = n => Math.round(n * 100) / 100;
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function roomCode() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ";
  let code;
  do { code = Array.from({ length: 5 }, () => letters[Math.floor(Math.random() * letters.length)]).join(""); }
  while (rooms.has(code));
  return code;
}
function increment(bid) { return bid < 1 ? 0.1 : bid < 5 ? 0.25 : bid < 10 ? 0.5 : 1; }
function nextBid(room) {
  const lot = room.lot;
  if (!lot.highestBidder) return lot.player.base;
  return round2(lot.currentBid + increment(lot.currentBid));
}

// ---------- queue building ----------
function buildQueue(teamCount) {
  const needed = teamCount * SQUAD_SIZE;
  const target = Math.min(PLAYERS.length, Math.ceil(needed * 1.45));
  const picked = new Map();
  const take = (list, n) => { for (const p of shuffle(list)) { if (n <= 0) break; if (!picked.has(p.id)) { picked.set(p.id, p); n--; } } };
  // Guarantee role coverage first so every team can build a legal XI.
  take(PLAYERS.filter(p => p.role === "WK"), teamCount + 4);
  take(PLAYERS.filter(p => p.role === "BOWL" || p.role === "AR"), teamCount * 6);
  take(PLAYERS.filter(p => !p.overseas), teamCount * 8);
  take(PLAYERS.filter(p => p.category === "marquee"), 16);
  take(PLAYERS, target - picked.size);
  const order = { marquee: 0, bat: 1, wk: 2, ar: 3, bowl: 4, young: 5 };
  let queue = [...picked.values()]
    .sort((a, b) => order[a.category] - order[b.category])
    .map(p => ({ playerId: p.id, mystery: false }));
  // Shuffle inside each category round, keep rounds in order.
  const rounds = {};
  for (const q of queue) (rounds[byId[q.playerId].category] ||= []).push(q);
  queue = ["marquee", "bat", "wk", "ar", "bowl", "young"].flatMap(c => shuffle(rounds[c] || []));
  // Turn 4 mid-pool lots into mystery wildcards (name + rating hidden until sold).
  const candidates = queue.map((q, i) => [q, i]).filter(([q]) => {
    const p = byId[q.playerId];
    return p.category !== "marquee" && p.rating >= 82 && p.rating <= 88;
  });
  for (const [, i] of shuffle(candidates).slice(0, 4)) queue[i].mystery = true;
  return queue;
}

// ---------- room / game logic ----------
function newPlayer(name, team, budget) {
  return { id: uid(), name, team, budget, squad: [], rtmSpent: false, captainId: null, lastSeen: Date.now() };
}
function overseasCount(player) { return player.squad.filter(s => byId[s.playerId] && byId[s.playerId].overseas).length; }
function canBuy(room, player, cricketer, price) {
  if (player.squad.length >= SQUAD_SIZE) return "Squad is already full (11)";
  if (cricketer.overseas && overseasCount(player) >= MAX_OVERSEAS) return "Overseas limit reached (max 4)";
  const spotsLeftAfter = SQUAD_SIZE - player.squad.length - 1;
  if (price > player.budget - spotsLeftAfter * MIN_RESERVE + 1e-9)
    return "Not enough budget (keep ₹" + MIN_RESERVE + " cr per empty spot)";
  return null;
}

function startAuction(room) {
  room.phase = "auction";
  room.queue = buildQueue(room.players.length);
  room.lotIndex = -1;
  room.soldLog = [];
  nextLot(room);
}
function nextLot(room) {
  room.rtm = null;
  if (room.players.every(p => p.squad.length >= SQUAD_SIZE) || room.lotIndex + 1 >= room.queue.length) {
    return finishAuction(room);
  }
  room.lotIndex++;
  const q = room.queue[room.lotIndex];
  room.lot = {
    player: byId[q.playerId], mystery: q.mystery,
    currentBid: 0, highestBidder: null, passed: new Set(),
    endsAt: Date.now() + LOT_MS,
  };
}
function sellLot(room) {
  const lot = room.lot;
  if (lot.highestBidder) {
    const winner = room.players.find(p => p.id === lot.highestBidder);
    winner.budget = round2(winner.budget - lot.currentBid);
    winner.squad.push({ playerId: lot.player.id, price: lot.currentBid, mystery: lot.mystery });
    room.soldLog.unshift({ playerId: lot.player.id, name: lot.player.name, price: lot.currentBid, team: winner.team, mystery: lot.mystery });
    room.lastSale = { playerId: lot.player.id, winnerId: winner.id, price: lot.currentBid };
    // RTM window only on big sales, so the auction does not stall after every lot.
    const eligible = room.players.some(p => p.id !== winner.id && !p.rtmSpent && !canBuy(room, p, lot.player, lot.currentBid));
    if (lot.currentBid >= 3 && eligible) {
      room.rtm = { endsAt: Date.now() + RTM_MS };
      room.phase = "rtm";
      return;
    }
  } else {
    room.soldLog.unshift({ playerId: lot.player.id, name: lot.player.name, price: 0, team: "Unsold", mystery: lot.mystery });
    room.lastSale = null;
  }
  nextLot(room);
}
function finishAuction(room) {
  // Auto-fill incomplete squads: leftover pool first (missing roles first), then
  // generated uncapped players. Indian generated players keep the overseas cap.
  const soldIds = new Set(room.players.flatMap(p => p.squad.map(s => s.playerId)));
  let leftovers = PLAYERS.filter(p => !soldIds.has(p.id));
  for (const player of room.players) {
    while (player.squad.length < SQUAD_SIZE) {
      const hasWK = player.squad.some(s => byId[s.playerId] && byId[s.playerId].role === "WK");
      const bowling = player.squad.filter(s => byId[s.playerId] && (byId[s.playerId].role === "BOWL" || byId[s.playerId].role === "AR")).length;
      let pick = leftovers.find(p => !hasWK && p.role === "WK" && !(p.overseas && overseasCount(player) >= MAX_OVERSEAS))
        || leftovers.find(p => bowling < 5 && (p.role === "BOWL" || p.role === "AR") && !(p.overseas && overseasCount(player) >= MAX_OVERSEAS))
        || leftovers.find(p => !(p.overseas && overseasCount(player) >= MAX_OVERSEAS));
      if (pick) {
        leftovers = leftovers.filter(p => p.id !== pick.id);
        const price = Math.min(MIN_RESERVE, Math.max(0, player.budget));
        player.budget = round2(player.budget - price);
        player.squad.push({ playerId: pick.id, price, auto: true });
      } else {
        const gen = {
          id: "gen-" + uid().slice(0, 8), name: "Uncapped Youngster", role: hasWK ? "BAT" : "WK",
          overseas: false, rating: 64 + Math.floor(Math.random() * 6), category: "young", base: MIN_RESERVE,
        };
        byId[gen.id] = gen;
        player.squad.push({ playerId: gen.id, price: 0, auto: true });
      }
    }
  }
  room.phase = "captain";
  room.lot = null; room.rtm = null;
}
function teamRating(player) {
  const squad = player.squad.map(s => byId[s.playerId]).filter(Boolean);
  const captain = squad.find(p => p.id === player.captainId) || squad.reduce((a, b) => (b.rating > a.rating ? b : a), squad[0]);
  const sum = squad.reduce((a, p) => a + p.rating, 0);
  let rating = (sum + (captain ? captain.rating : 0)) / (SQUAD_SIZE + 1);
  const hasWK = squad.some(p => p.role === "WK");
  const bowling = squad.filter(p => p.role === "BOWL" || p.role === "AR").length;
  if (hasWK) rating += 0.8;
  if (bowling >= 5) rating += 0.8; else rating -= (5 - bowling) * 0.7;
  rating += Math.min(1, player.budget / 20); // small bonus for money saved
  return Math.round(rating * 10) / 10;
}
const COMMENTARY = [
  "A last-over thriller decided by one big hit!",
  "The bowlers defended it brilliantly at the death.",
  "A captain's knock turned the whole match around.",
  "Dropped catches cost them dearly in the end.",
  "Powerplay fireworks set up a comfortable chase.",
  "Spin twins strangled the middle overs.",
  "Super Over drama — and nerves of steel won it!",
  "One over of carnage changed everything.",
];
function simulateKnockouts(room) {
  for (const p of room.players) {
    if (!p.captainId) {
      const best = p.squad.map(s => byId[s.playerId]).sort((a, b) => b.rating - a.rating)[0];
      if (best) p.captainId = best.id;
    }
    p.rating = teamRating(p);
  }
  let seeds = [...room.players].sort((a, b) => b.rating - a.rating);
  const rounds = [];
  const playMatch = (a, b) => {
    const diff = a.rating - b.rating;
    const aWins = Math.random() < 1 / (1 + Math.exp(-diff / 2.2));
    const winner = aWins ? a : b, loser = aWins ? b : a;
    const score = r => 145 + Math.round((r - 80) * 3 + Math.random() * 45);
    return {
      a: a.team, b: b.team, winner: winner.team,
      scoreA: score(a.rating), scoreB: score(b.rating),
      commentary: COMMENTARY[Math.floor(Math.random() * COMMENTARY.length)],
      _winner: winner,
    };
  };
  while (seeds.length > 1) {
    const name = seeds.length <= 2 ? "Final" : seeds.length <= 4 ? "Semi-finals" : "Quarter-finals";
    const matches = [], advancing = [];
    const list = [...seeds];
    // Top seeds get a bye when the count is not a power of two.
    const byes = [2, 4, 8].find(n => n >= list.length) - list.length;
    for (let i = 0; i < byes; i++) advancing.push(list.shift());
    while (list.length >= 2) {
      const m = playMatch(list.shift(), list.pop());
      matches.push(m); advancing.push(m._winner); delete m._winner;
    }
    rounds.push({ name, matches, byes: advancing.slice(0, byes).map(p => p.team) });
    seeds = advancing;
  }
  room.rounds = rounds;
  room.champion = seeds[0] ? { team: seeds[0].team, name: seeds[0].name, rating: seeds[0].rating } : null;
  room.phase = "done";
}

// Timer loop: close lots and RTM windows even if nobody is polling.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.updatedAt > ROOM_TTL_MS) { rooms.delete(code); continue; }
    if (room.phase === "auction" && room.lot && now >= room.lot.endsAt) sellLot(room);
    else if (room.phase === "rtm" && room.rtm && now >= room.rtm.endsAt) { room.phase = "auction"; nextLot(room); }
  }
}, 400);

// ---------- public state (no seat tokens, mystery lots stay hidden) ----------
function publicState(room, meId) {
  const lot = room.lot;
  return {
    code: room.code, phase: room.phase, hostId: room.hostId, budget: room.budget,
    serverNow: Date.now(),
    players: room.players.map(p => ({
      id: p.id, name: p.name, team: p.team, budget: p.budget, rtmSpent: p.rtmSpent,
      captainId: p.captainId, rating: p.rating || null, isHost: p.id === room.hostId, isMe: p.id === meId,
      overseas: overseasCount(p),
      squad: p.squad.map(s => {
        const c = byId[s.playerId];
        return { playerId: s.playerId, name: c ? c.name : "?", role: c ? c.role : "BAT", overseas: c ? c.overseas : false, rating: c ? c.rating : 0, price: s.price, auto: !!s.auto };
      }),
    })),
    lot: lot ? {
      name: lot.mystery ? "Mystery Wildcard" : lot.player.name,
      role: lot.player.role, overseas: lot.player.overseas,
      rating: lot.mystery ? null : lot.player.rating, category: lot.mystery ? "wildcard" : lot.player.category,
      base: lot.player.base, currentBid: lot.currentBid, nextBid: nextBid(room),
      highestBidder: lot.highestBidder, endsAt: lot.endsAt,
      passed: [...lot.passed], lotNumber: room.lotIndex + 1, totalLots: room.queue.length,
    } : null,
    rtm: room.phase === "rtm" && room.lastSale ? {
      endsAt: room.rtm.endsAt, price: room.lastSale.price,
      playerName: byId[room.lastSale.playerId].name,
      winnerTeam: (room.players.find(p => p.id === room.lastSale.winnerId) || {}).team,
    } : null,
    soldLog: room.soldLog.slice(0, 12),
    rounds: room.rounds || [], champion: room.champion || null,
  };
}

// ---------- HTTP ----------
const indexHtml = fs.readFileSync(path.join(__dirname, "public", "index.html"));
function send(res, status, body, type) {
  res.writeHead(status, { "Content-Type": type || "application/json", "Cache-Control": "no-store" });
  res.end(type ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise(resolve => {
    let data = "";
    req.on("data", c => { data += c; if (data.length > 20000) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(data || "{}")); } catch { resolve({}); } });
  });
}
const clean = (s, max) => String(s || "").trim().slice(0, max || 24);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean);
  try {
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html"))
      return send(res, 200, indexHtml, "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true, rooms: rooms.size });

    if (req.method === "POST" && url.pathname === "/api/rooms") {
      const b = await readBody(req);
      const name = clean(b.name), team = clean(b.team) || (name + "'s XI");
      if (!name) return send(res, 400, { error: "Enter your name" });
      const budget = [80, 100, 120].includes(Number(b.budget)) ? Number(b.budget) : 100;
      const host = newPlayer(name, team, budget);
      const room = {
        code: roomCode(), hostId: host.id, budget, phase: "lobby", players: [host],
        queue: [], lotIndex: -1, lot: null, rtm: null, lastSale: null, soldLog: [],
        rounds: [], champion: null, updatedAt: Date.now(),
      };
      rooms.set(room.code, room);
      return send(res, 200, { code: room.code, playerId: host.id, state: publicState(room, host.id) });
    }

    if (parts[0] === "api" && parts[1] === "rooms" && parts[2]) {
      const room = rooms.get(parts[2].toUpperCase());
      if (!room) return send(res, 404, { error: "Room not found — check the code" });
      room.updatedAt = Date.now();
      const action = parts[3];

      if (req.method === "GET" && action === "state") {
        const me = room.players.find(p => p.id === url.searchParams.get("playerId"));
        if (me) me.lastSeen = Date.now();
        return send(res, 200, { state: publicState(room, me ? me.id : null) });
      }
      if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
      const b = await readBody(req);
      const me = room.players.find(p => p.id === b.playerId);

      if (action === "join") {
        if (me) return send(res, 200, { code: room.code, playerId: me.id, state: publicState(room, me.id) }); // rejoin
        if (room.phase !== "lobby") return send(res, 400, { error: "Auction already started in this room" });
        if (room.players.length >= 8) return send(res, 400, { error: "Room is full (8 players)" });
        const name = clean(b.name), team = clean(b.team) || (name + "'s XI");
        if (!name) return send(res, 400, { error: "Enter your name" });
        if (room.players.some(p => p.team.toLowerCase() === team.toLowerCase()))
          return send(res, 400, { error: "That team name is taken in this room" });
        const player = newPlayer(name, team, room.budget);
        room.players.push(player);
        return send(res, 200, { code: room.code, playerId: player.id, state: publicState(room, player.id) });
      }
      if (!me) return send(res, 403, { error: "You are not in this room — rejoin with the code" });
      me.lastSeen = Date.now();

      if (action === "start") {
        if (me.id !== room.hostId) return send(res, 403, { error: "Only the host can start" });
        if (room.phase !== "lobby") return send(res, 400, { error: "Already started" });
        if (room.players.length < 2) return send(res, 400, { error: "Need at least 2 players" });
        startAuction(room);
      } else if (action === "bid") {
        if (room.phase !== "auction" || !room.lot) return send(res, 400, { error: "No live lot right now" });
        if (Date.now() >= room.lot.endsAt) return send(res, 400, { error: "Too late — lot closed" });
        if (room.lot.highestBidder === me.id) return send(res, 400, { error: "You are already the highest bidder" });
        const amount = b.amount ? round2(Number(b.amount)) : nextBid(room);
        if (!(amount >= nextBid(room))) return send(res, 400, { error: "Bid must be at least ₹" + nextBid(room) + " cr" });
        const problem = canBuy(room, me, room.lot.player, amount);
        if (problem) return send(res, 400, { error: problem });
        room.lot.currentBid = amount;
        room.lot.highestBidder = me.id;
        room.lot.passed.delete(me.id);
        room.lot.endsAt = Math.max(room.lot.endsAt, Date.now() + BID_EXTEND_MS);
        // Everyone else passed? Sell now.
        if (room.players.every(p => p.id === me.id || room.lot.passed.has(p.id) || p.squad.length >= SQUAD_SIZE)) sellLot(room);
      } else if (action === "pass") {
        if (room.phase !== "auction" || !room.lot) return send(res, 400, { error: "No live lot right now" });
        if (room.lot.highestBidder === me.id) return send(res, 400, { error: "You are the highest bidder — you cannot pass" });
        room.lot.passed.add(me.id);
        const active = room.players.filter(p => p.squad.length < SQUAD_SIZE);
        if (active.every(p => p.id === room.lot.highestBidder || room.lot.passed.has(p.id))) sellLot(room);
      } else if (action === "rtm") {
        if (room.phase !== "rtm" || !room.lastSale) return send(res, 400, { error: "No RTM window open" });
        if (me.id === room.lastSale.winnerId) return send(res, 400, { error: "You already won this player" });
        if (me.rtmSpent) return send(res, 400, { error: "Your RTM card is already used" });
        const cricketer = byId[room.lastSale.playerId];
        const problem = canBuy(room, me, cricketer, room.lastSale.price);
        if (problem) return send(res, 400, { error: problem });
        const winner = room.players.find(p => p.id === room.lastSale.winnerId);
        winner.squad = winner.squad.filter(s => s.playerId !== cricketer.id);
        winner.budget = round2(winner.budget + room.lastSale.price);
        me.budget = round2(me.budget - room.lastSale.price);
        me.squad.push({ playerId: cricketer.id, price: room.lastSale.price, rtm: true });
        me.rtmSpent = true;
        room.soldLog.unshift({ playerId: cricketer.id, name: cricketer.name, price: room.lastSale.price, team: me.team + " (RTM steal!)" });
        room.phase = "auction";
        nextLot(room);
      } else if (action === "captain") {
        if (room.phase !== "captain") return send(res, 400, { error: "Captain pick is not open" });
        if (!me.squad.some(s => s.playerId === b.squadPlayerId)) return send(res, 400, { error: "Pick a captain from your squad" });
        me.captainId = b.squadPlayerId;
      } else if (action === "knockouts") {
        if (me.id !== room.hostId) return send(res, 403, { error: "Only the host can start the knockouts" });
        if (room.phase !== "captain") return send(res, 400, { error: "Auction is not finished yet" });
        simulateKnockouts(room);
      } else if (action === "rematch") {
        if (me.id !== room.hostId) return send(res, 403, { error: "Only the host can restart" });
        for (const p of room.players) { p.budget = room.budget; p.squad = []; p.rtmSpent = false; p.captainId = null; p.rating = null; }
        room.phase = "lobby"; room.lot = null; room.rtm = null; room.soldLog = []; room.rounds = []; room.champion = null;
      } else {
        return send(res, 404, { error: "Unknown action" });
      }
      return send(res, 200, { state: publicState(room, me.id) });
    }
    return send(res, 404, { error: "Not found" });
  } catch (err) {
    console.error(err);
    return send(res, 500, { error: "Server error" });
  }
});

server.listen(PORT, "0.0.0.0", () => console.log("IPL Auction War Room listening on port " + PORT));

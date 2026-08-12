import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { CARDS, CARD_IDS, CATEGORIES } from "./lib/cards.mjs";
import { findMatches } from "./lib/matching.mjs";
import { ProfileStore } from "./lib/store.mjs";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC = join(ROOT, "public");
const store = new ProfileStore(join(ROOT, "data", "profiles.json"));
const PORT = Number(process.env.PORT || 4173);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".json": "application/json; charset=utf-8",
};

function json(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(data));
}

function cleanName(value, fallback = "") {
  return String(value || fallback).trim().replace(/[<>]/g, "").slice(0, 30);
}

function comparableName(value) {
  return cleanName(value).normalize("NFKC").toLocaleLowerCase("zh-CN");
}

async function body(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 100_000) throw new Error("请求内容过大");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw new Error("JSON 格式无效");
  }
}

function sanitizeInventory(input) {
  const inventory = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return inventory;
  for (const [id, value] of Object.entries(input)) {
    if (CARD_IDS.has(id)) inventory[id] = Math.max(0, Math.min(2, Number(value) || 0));
  }
  return inventory;
}

async function api(request, response, url) {
  const pathname = decodeURIComponent(url.pathname);
  if (request.method === "GET" && pathname === "/api/cards") {
    return json(response, 200, { cards: CARDS, categories: CATEGORIES });
  }

  if (request.method === "POST" && pathname === "/api/login") {
    const input = await body(request);
    const playerName = cleanName(input.playerName);
    if (!playerName) return json(response, 400, { error: "请输入玩家名字" });

    const data = await store.read();
    const existing = data.profiles.find(
      (profile) => comparableName(profile.playerName) === comparableName(playerName),
    );
    const profile = {
      id: existing?.id || randomUUID(),
      playerName,
      inventory: existing?.inventory || {},
      updatedAt: new Date().toISOString(),
    };
    await store.upsert(profile);
    return json(response, 200, { profile });
  }

  const profileMatch = pathname.match(/^\/api\/profiles\/([a-zA-Z0-9-]{1,64})$/);
  if (profileMatch && request.method === "GET") {
    const data = await store.read();
    const profile = data.profiles.find(({ id }) => id === profileMatch[1]);
    return profile ? json(response, 200, { profile }) : json(response, 404, { error: "未找到玩家" });
  }

  if (profileMatch && request.method === "PUT") {
    const data = await store.read();
    const existing = data.profiles.find(({ id }) => id === profileMatch[1]);
    if (!existing) return json(response, 404, { error: "未找到玩家" });
    const input = await body(request);
    const profile = {
      ...existing,
      inventory: sanitizeInventory(input.inventory),
      updatedAt: new Date().toISOString(),
    };
    await store.upsert(profile);
    return json(response, 200, { profile });
  }

  const matchRequest = pathname.match(/^\/api\/matches\/([a-zA-Z0-9-]{1,64})$/);
  if (matchRequest && request.method === "GET") {
    const data = await store.read();
    const current = data.profiles.find(({ id }) => id === matchRequest[1]);
    if (!current) return json(response, 404, { error: "未找到玩家" });
    const matches = findMatches(current, data.profiles, CARDS);
    return json(response, 200, {
      matches,
      memberCount: data.profiles.length,
    });
  }

  return false;
}

async function staticFile(response, pathname) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  const safePath = normalize(decodeURIComponent(requested)).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(PUBLIC, safePath);
  if (!filePath.startsWith(PUBLIC)) return false;
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return false;
    const contents = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": MIME[extname(filePath)] || "application/octet-stream",
      "Cache-Control": extname(filePath) === ".webp" ? "public, max-age=86400" : "no-cache",
    });
    response.end(contents);
    return true;
  } catch {
    return false;
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      const handled = await api(request, response, url);
      if (handled !== false) return;
      return json(response, 404, { error: "接口不存在" });
    }
    if (await staticFile(response, url.pathname)) return;
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("页面不存在");
  } catch (error) {
    json(response, 400, { error: error.message || "请求失败" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Clash Card Matchmaker: http://127.0.0.1:${PORT}`);
});

import { getD1 } from "../../../db";
import { CARDS, CARD_IDS, CATEGORIES } from "../../../lib/cards.mjs";
import { findMatches } from "../../../lib/matching.mjs";

type Profile = {
  id: string;
  playerName: string;
  inventory: Record<string, number>;
  updatedAt: string;
};

const DEMO_PROFILES: Profile[] = [
  {
    id: "moon-queen",
    playerName: "月光女皇",
    inventory: { giant: 2, balloon: 2, "electro-titan": 2, barbarian: 0, healer: 0, miner: 0, golem: 2, "ice-golem": 2, "builder-boxer-giant": 2, "super-dragon": 2, "ice-hound": 2 },
    updatedAt: "2026-08-12T10:18:00.000Z",
  },
  {
    id: "green-lightning",
    playerName: "绿色闪电",
    inventory: { barbarian: 0, goblin: 2, "meteor-golem": 2, headhunter: 2, druid: 2, "ruin-witch": 2, "builder-cannon-cart": 2, "builder-hog-glider": 2, "super-wall-breaker": 2, "super-yeti": 2, "super-wizard": 0 },
    updatedAt: "2026-08-12T09:58:00.000Z",
  },
  {
    id: "night-builder",
    playerName: "夜世界工头",
    inventory: { barbarian: 1, healer: 0, "builder-raged-barbarian": 2, "builder-sneaky-archer": 0, "builder-beta-minion": 2, "builder-baby-dragon": 2, "builder-power-pekka": 2, "super-wizard": 0, "rocket-balloon": 2, "super-minion": 2, "super-witch": 2 },
    updatedAt: "2026-08-12T09:46:00.000Z",
  },
];

function cleanName(value: unknown): string {
  return String(value ?? "").trim().replace(/[<>]/g, "").slice(0, 30);
}

function comparableName(value: unknown): string {
  return cleanName(value).normalize("NFKC").toLocaleLowerCase("zh-CN");
}

function sanitizeInventory(input: unknown): Record<string, number> {
  const inventory: Record<string, number> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return inventory;
  for (const [id, value] of Object.entries(input)) {
    if (CARD_IDS.has(id)) inventory[id] = Math.max(0, Math.min(2, Number(value) || 0));
  }
  return inventory;
}

function rowToProfile(row: Record<string, unknown>): Profile {
  return {
    id: String(row.id),
    playerName: String(row.player_name),
    inventory: JSON.parse(String(row.inventory_json || "{}")),
    updatedAt: String(row.updated_at),
  };
}

async function ensureStorage(db: D1Database) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY NOT NULL,
      player_name TEXT NOT NULL,
      player_name_key TEXT NOT NULL UNIQUE,
      inventory_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    )`),
    db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS profiles_player_name_key_unique ON profiles (player_name_key)"),
  ]);
  await db.batch(DEMO_PROFILES.map((profile) => db.prepare(
    "INSERT OR IGNORE INTO profiles (id, player_name, player_name_key, inventory_json, updated_at) VALUES (?, ?, ?, ?, ?)",
  ).bind(profile.id, profile.playerName, comparableName(profile.playerName), JSON.stringify(profile.inventory), profile.updatedAt)));
}

async function allProfiles(db: D1Database): Promise<Profile[]> {
  const result = await db.prepare("SELECT id, player_name, inventory_json, updated_at FROM profiles").all();
  return (result.results as Record<string, unknown>[]).map(rowToProfile);
}

function errorResponse(error: unknown) {
  return Response.json({ error: error instanceof Error ? error.message : "请求失败" }, { status: 400 });
}

async function handle(request: Request): Promise<Response> {
  try {
    const db = getD1();
    await ensureStorage(db);
    const pathname = decodeURIComponent(new URL(request.url).pathname);

    if (request.method === "GET" && pathname === "/api/cards") {
      return Response.json({ cards: CARDS, categories: CATEGORIES });
    }

    if (request.method === "POST" && pathname === "/api/login") {
      const input = (await request.json()) as { playerName?: string };
      const playerName = cleanName(input.playerName);
      if (!playerName) return Response.json({ error: "请输入玩家名字" }, { status: 400 });

      const key = comparableName(playerName);
      const existing = await db.prepare(
        "SELECT id, player_name, inventory_json, updated_at FROM profiles WHERE player_name_key = ? LIMIT 1",
      ).bind(key).first<Record<string, unknown>>();
      const updatedAt = new Date().toISOString();

      if (existing) {
        await db.prepare("UPDATE profiles SET player_name = ?, updated_at = ? WHERE id = ?")
          .bind(playerName, updatedAt, existing.id).run();
        return Response.json({ profile: { ...rowToProfile(existing), playerName, updatedAt } });
      }

      const profile: Profile = { id: crypto.randomUUID(), playerName, inventory: {}, updatedAt };
      await db.prepare(
        "INSERT INTO profiles (id, player_name, player_name_key, inventory_json, updated_at) VALUES (?, ?, ?, ?, ?)",
      ).bind(profile.id, playerName, key, "{}", updatedAt).run();
      return Response.json({ profile });
    }

    const profileMatch = pathname.match(/^\/api\/profiles\/([a-zA-Z0-9-]{1,64})$/);
    if (profileMatch && request.method === "GET") {
      const row = await db.prepare(
        "SELECT id, player_name, inventory_json, updated_at FROM profiles WHERE id = ? LIMIT 1",
      ).bind(profileMatch[1]).first<Record<string, unknown>>();
      return row ? Response.json({ profile: rowToProfile(row) }) : Response.json({ error: "未找到玩家" }, { status: 404 });
    }

    if (profileMatch && request.method === "PUT") {
      const row = await db.prepare(
        "SELECT id, player_name, inventory_json, updated_at FROM profiles WHERE id = ? LIMIT 1",
      ).bind(profileMatch[1]).first<Record<string, unknown>>();
      if (!row) return Response.json({ error: "未找到玩家" }, { status: 404 });
      const input = (await request.json()) as { inventory?: unknown };
      const profile = { ...rowToProfile(row), inventory: sanitizeInventory(input.inventory), updatedAt: new Date().toISOString() };
      await db.prepare("UPDATE profiles SET inventory_json = ?, updated_at = ? WHERE id = ?")
        .bind(JSON.stringify(profile.inventory), profile.updatedAt, profile.id).run();
      return Response.json({ profile });
    }

    const matchRequest = pathname.match(/^\/api\/matches\/([a-zA-Z0-9-]{1,64})$/);
    if (matchRequest && request.method === "GET") {
      const profiles = await allProfiles(db);
      const current = profiles.find(({ id }) => id === matchRequest[1]);
      if (!current) return Response.json({ error: "未找到玩家" }, { status: 404 });
      return Response.json({ matches: findMatches(current, profiles, CARDS), memberCount: profiles.length });
    }

    return Response.json({ error: "接口不存在" }, { status: 404 });
  } catch (error) {
    return errorResponse(error);
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;

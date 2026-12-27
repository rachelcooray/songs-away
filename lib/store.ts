import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SharedTrip } from "./types";

/*
 * Shared trips and meet-up invites. They go to the Supabase database when SUPABASE_URL and
 * SUPABASE_SECRET_KEY are set, and to a file on this computer when they aren't.
 *
 * Each row is locked with the secret in its own link. The database holds only a fingerprint
 * of that secret, so nobody can read a trip from the database alone.
 */
type Row = { id: string; data: string; version: number; expires_at: string };
type Backend = {
  get(id: string): Promise<Row | null>;
  add(row: Row): Promise<void>;
  /** False when someone else changed it first. */
  swap(row: Row): Promise<boolean>;
  drop(id: string): Promise<void>;
};

export const secret = () => randomBytes(9).toString("base64url");
const hash = (use: string, value: string) =>
  createHash("sha256").update(`songs-away:${use}:${value}`).digest();
const rowId = (id: string) => hash("row", id).toString("hex");

function lock(id: string, value: unknown) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", hash("lock", id), iv),
    body = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}

function unlock<T>(id: string, data: string): T {
  const raw = Buffer.from(data, "base64"),
    d = createDecipheriv("aes-256-gcm", hash("lock", id), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8"));
}

// ---- Supabase
// Read each time, so saving the key on the setup page works without a restart.
const settings = () => ({
  url: process.env.SUPABASE_URL?.replace(/\/+$/, ""),
  key: process.env.SUPABASE_SECRET_KEY,
});

export const usesDatabase = () => {
  const { url, key } = settings();
  return !!(url && key);
};

async function table(query: string, init: RequestInit = {}) {
  const { url, key } = settings();
  const res = await fetch(`${url}/rest/v1/songs_away${query}`, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    headers: {
      apikey: key!,
      ...(key!.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
  });
  if (!res.ok) throw new Error(`Database ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json().catch(() => [])) as Row[];
}

const supabase: Backend = {
  get: async (id) => (await table(`?id=eq.${id}&expires_at=gt.${new Date().toISOString()}`))[0] ?? null,
  add: async (row) => {
    await table("", { method: "POST", body: JSON.stringify(row) });
    table(`?expires_at=lt.${new Date().toISOString()}`, { method: "DELETE" }).catch(() => {});
  },
  swap: async (row) =>
    (
      await table(`?id=eq.${row.id}&version=eq.${row.version - 1}`, {
        method: "PATCH",
        body: JSON.stringify(row),
      })
    ).length > 0,
  drop: async (id) => {
    await table(`?id=eq.${id}`, { method: "DELETE" });
  },
};

// ---- A file, for running on your own computer
const FILE = path.join(process.cwd(), "data", "shared.json");
let queue: Promise<unknown> = Promise.resolve();

function file<T>(run: (rows: Record<string, Row>) => T): Promise<T> {
  const job = queue.then(async () => {
    const all: Record<string, Row> = await readFile(FILE, "utf8").then(
      JSON.parse,
      (e: NodeJS.ErrnoException) => {
        if (e.code === "ENOENT") return {};
        throw e;
      },
    );
    const rows = Object.fromEntries(
        Object.entries(all).filter(([, r]) => Date.parse(r.expires_at) > Date.now()),
      ),
      before = JSON.stringify(all),
      result = run(rows),
      after = JSON.stringify(rows);
    if (after !== before) {
      await mkdir(path.dirname(FILE), { recursive: true });
      await writeFile(`${FILE}.tmp`, after);
      await rename(`${FILE}.tmp`, FILE);
    }
    return result;
  });
  queue = job.catch(() => {});
  return job;
}

const local: Backend = {
  get: (id) => file((rows) => rows[id] ?? null),
  add: (row) =>
    file((rows) => {
      rows[row.id] = row;
    }),
  swap: (row) =>
    file((rows) => {
      if (rows[row.id]?.version !== row.version - 1) return false;
      rows[row.id] = row;
      return true;
    }),
  drop: (id) =>
    file((rows) => {
      delete rows[id];
    }),
};

const pick = () => (usesDatabase() ? supabase : local);
const db: Backend = {
  get: (id) => pick().get(id),
  add: (row) => pick().add(row),
  swap: (row) => pick().swap(row),
  drop: (id) => pick().drop(id),
};

// ---- What the app uses
type Kept = { expiresAt: number };
const until = (value: Kept) => new Date(value.expiresAt).toISOString();

export async function save<T extends Kept>(value: T, id = secret()): Promise<string> {
  await db.add({ id: rowId(id), data: lock(id, value), version: 1, expires_at: until(value) });
  return id;
}

export async function find<T extends Kept>(id: string): Promise<T | null> {
  const row = id ? await db.get(rowId(id)) : null;
  return row && unlock<T>(id, row.data);
}

/** Change one thing safely, even when two people change it at once. Gives null if it has expired. */
export async function update<T extends Kept, R>(id: string, run: (value: T) => R): Promise<R | null> {
  for (let tries = 0; tries < 6; tries++) {
    const row = id ? await db.get(rowId(id)) : null;
    if (!row) return null;
    const value = unlock<T>(id, row.data),
      result = run(value);
    if (
      await db.swap({ id: row.id, data: lock(id, value), version: row.version + 1, expires_at: until(value) })
    )
      return result;
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 80));
  }
  throw new Error("Too many changes at once.");
}

export const remove = (id: string) => db.drop(rowId(id));

export async function saveTrip(trip: SharedTrip): Promise<string> {
  const id = await save(trip);
  // The shop's code points to the trip, and is locked the same way.
  if (trip.code) await save({ trip: id, expiresAt: trip.expiresAt }, trip.code);
  return id;
}

export const findTrip = (id: string) => find<SharedTrip>(id).then((t) => (t?.key ? t : null));
export const updateTrip = <R>(id: string, run: (trip: SharedTrip) => R) => update<SharedTrip, R>(id, run);

export async function findByCode(code: string): Promise<SharedTrip | null> {
  const link = await find<{ trip: string } & Kept>(code);
  return link?.trip ? findTrip(link.trip) : null;
}

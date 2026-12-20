import { cookies } from "next/headers";
import { fmtStamp } from "./format";
import { seedJobs, SEED_TOKENS } from "./seed";
import {
  STAGES,
  type CustomerJob,
  type ExtraItem,
  type ItemStatus,
  type Job,
  type Stage,
} from "./types";

/**
 * Serverless-safe demo store.
 *
 * All state lives in ONE compact cookie (`wrt_state`): a base64url-encoded JSON
 * "overlay" on top of the seeded jobs. Only changes are stored (stage moves,
 * item decisions, new items, new jobs) and photos are referenced by key, never
 * embedded, so the cookie stays far below the 4KB browser limit.
 */
const COOKIE = "wrt_state";
const MAX_COOKIE_CHARS = 3500;
export const MAX_CUSTOM_JOBS = 5;

type ItemResult = [status: ItemStatus, respondedAt: string, seconds: number];
interface Overlay {
  /** stage index */
  g?: number;
  /** newly added extra-work items */
  x?: ExtraItem[];
  /** decisions on items: id -> result */
  r?: Record<string, ItemResult>;
}
interface State {
  v: 1;
  /** epoch ms the demo state was (re)created */
  t: number;
  /** overlays for seeded jobs, by token */
  o: Record<string, Overlay>;
  /** jobs created in this session */
  c: Job[];
}

export class StoreError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const fresh = (): State => ({ v: 1, t: Date.now(), o: {}, c: [] });

function encode(s: State): string {
  return Buffer.from(JSON.stringify(s), "utf8").toString("base64url");
}
function decode(v: string): State | null {
  try {
    const s = JSON.parse(Buffer.from(v, "base64url").toString("utf8")) as State;
    if (s && s.v === 1 && typeof s.t === "number" && s.o && Array.isArray(s.c)) return s;
  } catch {
    /* fall through to fresh seed */
  }
  return null;
}

async function readState(): Promise<State> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  return (raw && decode(raw)) || fresh();
}

async function writeState(s: State): Promise<void> {
  const value = encode(s);
  if (value.length > MAX_COOKIE_CHARS) {
    throw new StoreError("Demo storage is full. Tap Reset Demo to start fresh.", 413);
  }
  const jar = await cookies();
  jar.set(COOKIE, value, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.VERCEL === "1",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function resetState(): Promise<void> {
  await writeState(fresh());
}

/** Materialise the full job list (seeds + overlays + custom jobs). */
function materialise(s: State): Job[] {
  const jobs = seedJobs().map((job) => {
    const o = s.o[job.token];
    if (!o) return seedPending(job, s.t);
    const items = [...job.items, ...(o.x ?? [])].map((it) => {
      const r = o.r?.[it.id];
      if (!r) return it;
      return { ...it, status: r[0], respondedAt: r[1], responseSeconds: r[2] };
    });
    return seedPending(
      { ...job, stage: o.g !== undefined ? (STAGES[o.g] ?? job.stage) : job.stage, items },
      s.t,
    );
  });
  return [...jobs, ...s.c];
}

/** Seeded pending items count their "waiting" clock from when the demo was seeded. */
function seedPending(job: Job, t: number): Job {
  return {
    ...job,
    items: job.items.map((it) => (it.status === "pending" && it.rq === undefined ? { ...it, rq: t } : it)),
  };
}

export async function listJobs(): Promise<Job[]> {
  return materialise(await readState());
}

/** Customer-safe projection of ONE job. Never includes phone numbers or other jobs. */
export function toCustomerJob(job: Job): CustomerJob {
  return {
    token: job.token,
    customer: job.customer,
    year: job.year,
    make: job.make,
    model: job.model,
    rego: job.rego,
    bay: job.bay,
    service: job.service,
    basePrice: job.basePrice,
    stage: job.stage,
    stageIndex: STAGES.indexOf(job.stage),
    eta: job.eta,
    items: job.items,
  };
}

export async function getJobByToken(token: string): Promise<Job | null> {
  if (typeof token !== "string" || token.length > 64) return null;
  return (await listJobs()).find((j) => j.token === token) ?? null;
}

/* ---------------------------------- mutations --------------------------------- */

export async function respondToItem(
  token: string,
  itemId: string,
  decision: "approved" | "declined",
): Promise<Job> {
  const s = await readState();
  const job = materialise(s).find((j) => j.token === token);
  if (!job) throw new StoreError("Tracking link not found", 404);
  // Strict isolation: the item must belong to THIS job. Anything else is a 404,
  // so a token holder can't even confirm that another job's item id exists.
  const item = job.items.find((i) => i.id === itemId);
  if (!item) throw new StoreError("Extra work item not found for this tracking link", 404);
  if (item.status !== "pending") {
    throw new StoreError(`This request was already ${item.status}`, 409);
  }

  const now = Date.now();
  const seconds = Math.max(1, Math.round((now - (item.rq ?? s.t)) / 1000));
  const result: ItemResult = [decision, fmtStamp(now), seconds];
  let stageIdx = STAGES.indexOf(job.stage);
  if (decision === "approved" && job.stage === "Awaiting Approval") stageIdx = STAGES.indexOf("Repairing");

  patchJob(s, token, (o, custom) => {
    if (custom) {
      custom.items = custom.items.map((i) =>
        i.id === itemId ? { ...i, status: result[0], respondedAt: result[1], responseSeconds: result[2] } : i,
      );
      custom.stage = STAGES[stageIdx];
    } else {
      o.r = { ...(o.r ?? {}), [itemId]: result };
      o.g = stageIdx;
    }
  });
  await writeState(s);
  return materialise(s).find((j) => j.token === token)!;
}

export async function setStage(id: string, stage: Stage): Promise<Job> {
  const s = await readState();
  const job = materialise(s).find((j) => j.id === id);
  if (!job) throw new StoreError("Job not found", 404);
  patchJob(s, job.token, (o, custom) => {
    if (custom) custom.stage = stage;
    else o.g = STAGES.indexOf(stage);
  });
  await writeState(s);
  return materialise(s).find((j) => j.id === id)!;
}

export async function addExtraWork(
  id: string,
  input: { photo: ExtraItem["photo"]; note: string; plain: string; price: number },
): Promise<Job> {
  const s = await readState();
  const job = materialise(s).find((j) => j.id === id);
  if (!job) throw new StoreError("Job not found", 404);
  const now = Date.now();
  const item: ExtraItem = {
    id: `item-${randomId(6)}`,
    photo: input.photo,
    note: input.note,
    plain: input.plain,
    price: input.price,
    status: "pending",
    requestedAt: fmtStamp(now),
    rq: now,
  };
  patchJob(s, job.token, (o, custom) => {
    if (custom) {
      custom.items = [...custom.items, item];
      custom.stage = "Awaiting Approval";
    } else {
      o.x = [...(o.x ?? []), item];
      o.g = STAGES.indexOf("Awaiting Approval");
    }
  });
  await writeState(s);
  return materialise(s).find((j) => j.id === id)!;
}

export async function createJob(input: {
  customer: string;
  phone: string;
  year: number;
  make: string;
  model: string;
  rego: string;
  service: string;
  basePrice: number;
}): Promise<Job> {
  const s = await readState();
  if (s.c.length >= MAX_CUSTOM_JOBS) {
    throw new StoreError("Demo limit reached (5 new jobs). Tap Reset Demo to start fresh.", 409);
  }
  const all = materialise(s);
  const token = uniqueToken(all);
  const bay = (Math.max(0, ...all.map((j) => j.bay)) % 8) + 1;
  const job: Job = {
    id: `job-${token.slice(4)}`,
    token,
    ...input,
    bay,
    stage: "Checked In",
    eta: fmtStamp(Date.now() + 4 * 60 * 60 * 1000),
    items: [],
  };
  s.c.push(job);
  await writeState(s);
  return job;
}

function patchJob(s: State, token: string, fn: (o: Overlay, custom?: Job) => void) {
  const custom = s.c.find((j) => j.token === token);
  if (custom) return fn({}, custom);
  if (!(SEED_TOKENS as readonly string[]).includes(token)) throw new StoreError("Job not found", 404);
  const o = (s.o[token] ??= {});
  fn(o);
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
function randomId(len: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
function uniqueToken(existing: Job[]): string {
  for (;;) {
    const t = `tok-${randomId(8)}`;
    if (!existing.some((j) => j.token === t)) return t;
  }
}

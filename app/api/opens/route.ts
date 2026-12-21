import { json } from "@/lib/api";
import { listOpens } from "@/lib/opens";

export const dynamic = "force-dynamic";

/** Dashboard data. Requires the dashboard key (?key= or x-opens-key header), verified in the database. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const key = url.searchParams.get("key") ?? req.headers.get("x-opens-key") ?? "";
  if (!key || key.length > 200) return json({ error: "Unauthorised" }, 401);
  const rows = await listOpens(key);
  if (rows === "unauthorised") return json({ error: "Unauthorised" }, 401);
  if (!rows) return json({ error: "Could not load opens" }, 502);
  return json({ rows, generated_at: new Date().toISOString() });
}

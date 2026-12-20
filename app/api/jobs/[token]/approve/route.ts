import { cleanText, fail, json, readBody } from "@/lib/api";
import { respondToItem, toCustomerJob } from "@/lib/store";

/** Customer endpoint: approve/decline an extra-work item that belongs to THIS token's job. */
export async function POST(req: Request, ctx: RouteContext<"/api/jobs/[token]/approve">) {
  try {
    const { token } = await ctx.params;
    const body = await readBody(req);
    if (!body) return json({ error: "Invalid request body" }, 400);
    const itemId = cleanText(body.itemId, 64);
    const decision = body.decision;
    if (!itemId) return json({ error: "itemId is required" }, 400);
    if (decision !== "approved" && decision !== "declined") {
      return json({ error: 'decision must be "approved" or "declined"' }, 400);
    }
    const job = await respondToItem(token, itemId, decision);
    return json({ job: toCustomerJob(job) });
  } catch (e) {
    return fail(e);
  }
}

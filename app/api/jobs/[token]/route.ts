import { fail, json } from "@/lib/api";
import { getJobByToken, toCustomerJob } from "@/lib/store";

/** Customer endpoint: returns ONLY the single job matching the token. */
export async function GET(_req: Request, ctx: RouteContext<"/api/jobs/[token]">) {
  try {
    const { token } = await ctx.params;
    const job = await getJobByToken(token);
    if (!job) return json({ error: "Tracking link not found" }, 404);
    return json({ job: toCustomerJob(job) });
  } catch (e) {
    return fail(e);
  }
}

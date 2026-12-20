import { fail, json, readBody } from "@/lib/api";
import { setStage } from "@/lib/store";
import { STAGES, type Stage } from "@/lib/types";

export async function PATCH(req: Request, ctx: RouteContext<"/api/staff/jobs/[id]">) {
  try {
    const { id } = await ctx.params;
    const b = await readBody(req);
    const stage = b?.stage;
    if (typeof stage !== "string" || !(STAGES as readonly string[]).includes(stage)) {
      return json({ error: `stage must be one of: ${STAGES.join(", ")}` }, 400);
    }
    return json({ job: await setStage(id, stage as Stage) });
  } catch (e) {
    return fail(e);
  }
}

import { cleanText, fail, json, readBody } from "@/lib/api";
import { addExtraWork } from "@/lib/store";
import { PHOTO_KEYS, type PhotoKey } from "@/lib/types";

/** The mechanic sets the exact price. Nothing here (or in /api/translate) ever computes one. */
export async function POST(req: Request, ctx: RouteContext<"/api/staff/jobs/[id]/extra-work">) {
  try {
    const { id } = await ctx.params;
    const b = await readBody(req);
    if (!b) return json({ error: "Invalid request body" }, 400);
    const photo = b.photo;
    const note = cleanText(b.note, 140);
    const plain = cleanText(b.plain, 420);
    const price = Number(b.price);
    if (typeof photo !== "string" || !(PHOTO_KEYS as readonly string[]).includes(photo)) {
      return json({ error: "Choose an inspection photo" }, 400);
    }
    if (!note) return json({ error: "Mechanic shorthand is required" }, 400);
    if (!plain) return json({ error: "Plain-English explanation is required" }, 400);
    if (!Number.isFinite(price) || price <= 0 || price > 100000) {
      return json({ error: "Enter an exact price in A$ (ex. GST)" }, 400);
    }
    const job = await addExtraWork(id, {
      photo: photo as PhotoKey,
      note,
      plain,
      price: Math.round(price * 100) / 100,
    });
    return json({ job }, 201);
  } catch (e) {
    return fail(e);
  }
}

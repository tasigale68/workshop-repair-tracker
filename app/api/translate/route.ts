import { json, readBody } from "@/lib/api";
import { translateShorthand } from "@/lib/translate";

/** Shorthand -> plain English. Never reads, writes or alters pricing. */
export async function POST(req: Request) {
  const body = await readBody(req);
  const shorthand = typeof body?.shorthand === "string" ? body.shorthand : "";
  if (!shorthand.trim()) return json({ error: "shorthand is required" }, 400);
  return json(translateShorthand(shorthand));
}

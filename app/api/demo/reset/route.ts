import { fail, json } from "@/lib/api";
import { resetState } from "@/lib/store";

export async function POST() {
  try {
    await resetState();
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

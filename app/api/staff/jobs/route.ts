import { cleanText, fail, json, readBody } from "@/lib/api";
import { createJob, listJobs } from "@/lib/store";

/** Staff endpoints are separate from the customer token endpoints. */
export async function GET() {
  try {
    return json({ jobs: await listJobs(), now: Date.now() });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    const b = await readBody(req);
    if (!b) return json({ error: "Invalid request body" }, 400);
    const customer = cleanText(b.customer, 60);
    const phone = cleanText(b.phone, 20);
    const make = cleanText(b.make, 30);
    const model = cleanText(b.model, 40);
    const rego = cleanText(b.rego, 10).toUpperCase();
    const service = cleanText(b.service, 90);
    const year = Number(b.year);
    const basePrice = Number(b.basePrice);
    if (!customer) return json({ error: "Customer name is required" }, 400);
    if (!/^[\d\s+()-]{8,20}$/.test(phone)) return json({ error: "Enter a valid mobile number" }, 400);
    if (!make || !model) return json({ error: "Vehicle make and model are required" }, 400);
    if (!Number.isInteger(year) || year < 1950 || year > 2030) return json({ error: "Enter a valid year" }, 400);
    if (!rego) return json({ error: "Rego is required" }, 400);
    if (!service) return json({ error: "Service description is required" }, 400);
    if (!Number.isFinite(basePrice) || basePrice < 0 || basePrice > 100000) {
      return json({ error: "Enter a valid base price (A$ ex. GST)" }, 400);
    }
    const job = await createJob({
      customer,
      phone,
      year,
      make,
      model,
      rego,
      service,
      basePrice: Math.round(basePrice * 100) / 100,
    });
    return json({ job }, 201);
  } catch (e) {
    return fail(e);
  }
}

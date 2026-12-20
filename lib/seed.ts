import type { Job } from "./types";

export const SEED_TOKENS = ["tok-hilux-842", "tok-cx5-319", "tok-ranger-504"] as const;

export function seedJobs(): Job[] {
  return [
    {
      id: "job-hilux",
      token: "tok-hilux-842",
      customer: "Liam Henderson",
      phone: "0412 348 901",
      year: 2021,
      make: "Toyota",
      model: "Hilux SR5",
      rego: "842-KLM",
      bay: 1,
      service: "60,000km Logbook Service & Safety Check",
      basePrice: 390,
      stage: "Awaiting Approval",
      eta: "21-12-2026 15:30 AEST",
      items: [
        {
          id: "item-hilux-brakes",
          photo: "brake-rotor",
          note: "front pads 2mm, rotors scored, lipped",
          plain:
            "Your front brake pads are worn down to 2mm (nearly metal-on-metal) and the brake discs have deep grooves. Replacing both front pads and discs today keeps your stopping distance safe and avoids damaging the calipers.",
          price: 480,
          status: "pending",
          requestedAt: "21-12-2026 08:15 AEST",
        },
      ],
    },
    {
      id: "job-cx5",
      token: "tok-cx5-319",
      customer: "Sarah Mitchell",
      phone: "0421 887 214",
      year: 2019,
      make: "Mazda",
      model: "CX-5 Touring",
      rego: "319-VPR",
      bay: 2,
      service: "Full Service & Suspension Inspection",
      basePrice: 320,
      stage: "Repairing",
      eta: "21-12-2026 14:00 AEST",
      items: [
        {
          id: "item-cx5-belt",
          photo: "serpentine-belt",
          note: "drive belt cracked & glazing, tensioner noisy",
          plain:
            "The main engine drive belt has visible cracks and a noisy tensioner pulley. Replacing it now prevents the belt snapping on the road and leaving you without power steering or alternator charge.",
          price: 295,
          status: "approved",
          requestedAt: "21-12-2026 07:40 AEST",
          respondedAt: "21-12-2026 07:42 AEST",
          responseSeconds: 134,
        },
      ],
    },
    {
      id: "job-ranger",
      token: "tok-ranger-504",
      customer: "Dave Kowalski",
      phone: "0438 991 540",
      year: 2022,
      make: "Ford",
      model: "Ranger Wildtrak",
      rego: "504-BGT",
      bay: 3,
      service: "Pre-Trip Towing Check & Cooling System",
      basePrice: 280,
      stage: "Diagnosing",
      eta: "21-12-2026 16:30 AEST",
      items: [],
    },
  ];
}

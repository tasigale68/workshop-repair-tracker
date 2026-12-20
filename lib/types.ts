export const STAGES = [
  "Checked In",
  "Diagnosing",
  "Awaiting Approval",
  "Repairing",
  "Quality Check",
  "Ready for Pickup",
] as const;

export type Stage = (typeof STAGES)[number];

export const PHOTO_KEYS = [
  "brake-rotor",
  "serpentine-belt",
  "coolant-hose",
  "battery-terminal",
] as const;
export type PhotoKey = (typeof PHOTO_KEYS)[number];

export const PHOTOS: Record<PhotoKey, { label: string; alt: string; chip: string }> = {
  "brake-rotor": {
    label: "Worn Front Brake Pads & Scored Rotors",
    alt: "Inspection photo of a scored brake rotor and worn brake pad",
    chip: "front pads 2mm, rotors scored",
  },
  "serpentine-belt": {
    label: "Cracked Drive Belt",
    alt: "Inspection photo of a cracked serpentine drive belt",
    chip: "drive belt cracked, tensioner noisy",
  },
  "coolant-hose": {
    label: "Weeping Coolant Hose",
    alt: "Inspection photo of a weeping radiator hose clamp",
    chip: "top radiator hose weeping at clamp",
  },
  "battery-terminal": {
    label: "Corroded Battery Terminals",
    alt: "Inspection photo of corroded battery terminals",
    chip: "battery failed load test 280CCA, terminals corroded",
  },
};

export type ItemStatus = "pending" | "approved" | "declined";

export interface ExtraItem {
  id: string;
  photo: PhotoKey;
  /** Mechanic shorthand */
  note: string;
  /** Plain-English explanation shown to the customer */
  plain: string;
  /** Price in A$ ex. GST, set by the mechanic */
  price: number;
  status: ItemStatus;
  /** dd-mm-yyyy HH:mm AEST */
  requestedAt: string;
  respondedAt?: string;
  responseSeconds?: number;
  /** Epoch ms the request was raised (used for live "waiting" timers). */
  rq?: number;
}

export interface Job {
  id: string;
  token: string;
  customer: string;
  phone: string;
  year: number;
  make: string;
  model: string;
  rego: string;
  bay: number;
  service: string;
  /** A$ ex. GST */
  basePrice: number;
  stage: Stage;
  eta: string;
  items: ExtraItem[];
}

/** What a customer is allowed to see for ONE tracking token. */
export interface CustomerJob {
  token: string;
  customer: string;
  year: number;
  make: string;
  model: string;
  rego: string;
  bay: number;
  service: string;
  basePrice: number;
  stage: Stage;
  stageIndex: number;
  eta: string;
  items: ExtraItem[];
}

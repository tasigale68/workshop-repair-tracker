import { firstName, moneyEx, moneyInc } from "./format";
import type { ExtraItem, Job } from "./types";

type Vehicle = Pick<Job, "year" | "make" | "model" | "rego" | "customer">;

export function newJobSms(shop: string, job: Vehicle, url: string): string {
  return `Hi ${firstName(job.customer)}, it's ${shop}. Your ${job.make} ${job.model} (${job.rego}) is checked in. Follow live progress and approve any extra work in one tap, no phone tag: ${url}`;
}

export function approvalSms(shop: string, job: Vehicle, item: Pick<ExtraItem, "price" | "plain">, url: string): string {
  return `Hi ${firstName(job.customer)}, ${shop} here. We found extra work on your ${job.make} ${job.model} (${job.rego}). Fixed quote ${moneyInc(item.price)} inc. GST (${moneyEx(item.price)} + GST). See the photo and approve in one tap: ${url}`;
}

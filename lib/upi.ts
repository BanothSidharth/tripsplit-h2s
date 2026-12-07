/**
 * Build a UPI deep link. Every UPI app on Android understands this URI; iOS apps
 * register the same scheme. `am` is optional: omit it and the payer types the amount.
 */
export function upiLink(input: {
  vpa: string;
  name: string;
  amountPaise?: number;
  note?: string;
  currency?: string;
}): string {
  const params = new URLSearchParams();
  params.set("pa", input.vpa);
  params.set("pn", input.name);
  params.set("cu", input.currency ?? "INR");
  if (input.amountPaise && input.amountPaise > 0) {
    params.set("am", (input.amountPaise / 100).toFixed(2));
  }
  if (input.note) params.set("tn", input.note);
  return `upi://pay?${params.toString()}`;
}

/** True on phones, where a upi:// link actually opens an app. */
export function canOpenUpi(): boolean {
  if (typeof navigator === "undefined") return false;
  return /android|iphone|ipad|ipod/i.test(navigator.userAgent);
}

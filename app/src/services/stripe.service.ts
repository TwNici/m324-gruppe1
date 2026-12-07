export type Plan = { name: string; priceId: string; plan: string };

export async function getPlans(): Promise<Plan[]> {
  const response = await fetch("/api/stripe/plans");
  return response.json();
}

export function startCheckout(priceId: string) {
  window.location.assign(`/api/stripe/checkout?price=${priceId}`);
}

export function isPaymentSuccessful(): boolean {
  return new URLSearchParams(window.location.search).get("payment") === "success";
}

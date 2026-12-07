export type User = { email: string; plan: string };

async function postAuth(path: string, email: string, password: string): Promise<User> {
  const response = await fetch(`/api/auth${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error ?? "Something went wrong, please try again");
  }
  return data;
}

export function register(email: string, password: string): Promise<User> {
  return postAuth("/register", email, password);
}

export function login(email: string, password: string): Promise<User> {
  return postAuth("/login", email, password);
}

export async function logout(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
}

export async function getCurrentUser(): Promise<User | null> {
  const response = await fetch("/api/auth/me");
  return response.ok ? response.json() : null;
}

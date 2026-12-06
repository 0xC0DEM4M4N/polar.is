/** Private keys that let the HC Webhook app post sessions without a login. */
export async function hashKey(key: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return "pis_" + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export interface IngestLink {
  hash: string;
  created: string;
  lastSync: string | null;
  lastCount: number;
}

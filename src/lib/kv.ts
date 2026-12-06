import { getCloudflareContext } from "@opennextjs/cloudflare";

// Helper to get KV namespace with local dev fallback
export function getKV() {
  // process.env only carries string bindings (vars/secrets) under OpenNext for
  // Cloudflare — KV namespaces are objects and must be read from the Cloudflare
  // context instead, see node_modules/@opennextjs/cloudflare's populateProcessEnv.
  const kv = getCloudflareContext().env.POLAR_SESSIONS;

  // Return real KV in Cloudflare runtime
  if (kv) {
    return kv;
  }

  // Return a no-op mock for local Next.js dev server (npm run dev)
  // This lets the frontend render without crashing when KV isn't available
  return {
    get: async () => null,
    getWithMetadata: async <M,>() => ({ value: null as string | null, metadata: null as M | null, cacheStatus: null }),
    put: async () => {},
    delete: async () => {},
    list: async () => ({ keys: [], list_complete: true, cacheStatus: null }),
  };
}

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { loadEnv } from "vite";

// CSS parsers can silently discard rules around unresolved Git conflicts.
const conflict = /^(?:<{7} |={7}\s*$|>{7} |\|{7} )/m;
async function check(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await check(path);
    else if (
      /\.(css|jsx?|mjs|html)$/.test(entry.name) &&
      conflict.test(await readFile(path, "utf8"))
    ) {
      throw new Error(`Unresolved Git conflict in ${path}`);
    }
  }
}
await check("src");
console.log("Frontend source is free of Git conflict markers.");

// Render builds need the API address embedded in the static bundle.
const env = loadEnv("production", process.cwd(), "");
if (process.env.RENDER === "true" || process.env.RENDER_SERVICE_ID) {
  const address = env.VITE_API_BASE_URL || process.env.VITE_API_BASE_URL;
  let url;
  try {
    url = new URL(address);
  } catch {
    throw new Error(
      "Set VITE_API_BASE_URL to your backend HTTPS URL ending in /api on Render.",
    );
  }
  if (
    url.protocol !== "https:" ||
    url.hostname === "localhost" ||
    !/\/api\/?$/.test(url.pathname)
  ) {
    throw new Error(
      "VITE_API_BASE_URL must be a public HTTPS URL ending in /api.",
    );
  }
}

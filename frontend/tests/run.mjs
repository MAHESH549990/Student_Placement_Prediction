// Start both isolated servers without relying on shell process-tree cleanup.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { build, createServer, preview } from "vite";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const production = process.argv.includes("--production");
const testArgs = process.argv.slice(2).filter((arg) => arg !== "--production");
const python =
  process.env.TEST_PYTHON ||
  (process.platform === "win32"
    ? "../backend/.venv/Scripts/python.exe"
    : "../backend/.venv/bin/python");
const backend = spawn(python, ["../backend/tests/browser_server.py"], {
  stdio: ["pipe", "inherit", "inherit"],
  windowsHide: true,
});
const closed = once(backend, "close");
let vite;
try {
  process.env.VITE_API_BASE_URL = "http://127.0.0.1:5057/api";
  const server = { host: "127.0.0.1", port: 5179, strictPort: true };
  if (production) {
    await build();
    vite = await preview({ preview: server });
  } else {
    vite = await createServer({
      server: { ...server, hmr: false, watch: null },
    });
    await vite.listen();
  }
  for (let i = 0; i <= 120; i++) {
    if (backend.exitCode !== null || i === 120)
      throw Error("Isolated Flask server failed to start");
    const ready = await fetch("http://127.0.0.1:5057/sample.pdf").catch(
      () => null,
    );
    if (ready?.ok && ready.headers.get("content-type") === "application/pdf")
      break;
    await delay(500);
  }
  const runner = spawn(
    process.execPath,
    [require.resolve("@playwright/test/cli"), "test", ...testArgs],
    { stdio: "inherit", windowsHide: true },
  );
  const [code] = await once(runner, "exit");
  process.exitCode = code ?? 1;
} finally {
  backend.stdin.end();
  if (production && vite) {
    await new Promise((resolve, reject) =>
      vite.httpServer.close((error) => (error ? reject(error) : resolve())),
    );
  } else {
    await vite?.close();
  }
  await closed;
}

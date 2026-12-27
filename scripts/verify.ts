/**
 * Starts the built app on a port of its own and runs the black-box suite and the browser journey
 * against it. Uses the local Docker database only, whatever .env.local says, and no model key.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

const PORT = "3105";
const url = `http://localhost:${PORT}`;
const database =
  process.env.VERIFY_DATABASE_URL ?? "postgres://twiggy:twiggy@localhost:5433/twiggy";
if (new URL(database).hostname !== "localhost") {
  throw new Error("This check places orders, so it only uses a local database.");
}
const env = {
  ...process.env,
  PORT,
  APP_URL: url,
  BASE_URL: url,
  DATABASE_URL: database,
  BETTER_AUTH_SECRET: "only-for-local-checks-only-for-local-checks",
  // Empty, not missing: Next would fill a missing one from .env.local.
  GENIE_API_KEY: "",
  GENIE_FALLBACK_API_KEY: "",
};

const run = (args: string[]) =>
  new Promise<number>((resolve, reject) => {
    const child = spawn(process.execPath, args, { env, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });

const health = () =>
  fetch(`${url}/api/health`).then(
    async (answer) => ({ ok: answer.ok, words: await answer.text() }),
    () => null,
  );

if (!existsSync(".next/BUILD_ID")) throw new Error("Run npm run build first.");
if (await health()) throw new Error(`Something already runs on port ${PORT}. Stop it first.`);

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start"], {
  env,
  stdio: ["ignore", "ignore", "inherit"],
});
try {
  let state = await health();
  for (let tries = 0; !state?.ok && tries < 60; tries++) {
    if (server.exitCode !== null) throw new Error("The app stopped while starting.");
    await new Promise((resolve) => setTimeout(resolve, 500));
    state = await health();
  }
  if (!state?.ok) {
    throw new Error(`Not ready: ${state?.words ?? "no answer"}. Run npm run db:up and db:setup.`);
  }
  // One after the other: the suite loads the app, and the journey should not wait on it.
  const journey = await run(["node_modules/tsx/dist/cli.mjs", "tests/e2e/order.ts"]);
  const suite = process.argv.includes("--journey")
    ? 0
    : await run(["node_modules/vitest/vitest.mjs", "run", "-c", "vitest.conformance.config.ts"]);
  process.exitCode = journey || suite;
} finally {
  server.kill();
}

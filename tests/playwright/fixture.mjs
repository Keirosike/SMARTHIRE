import { spawn } from "node:child_process";
import { once } from "node:events";
import { createAuthMock } from "../auth/mock-supabase.mjs";

const mock = createAuthMock();
mock.server.listen(0, "127.0.0.1");
await once(mock.server, "listening");
const mode = process.env.SMARTHIRE_TEST_PRODUCTION_BUILD === "1" ? "start" : "dev";
const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", mode, "--hostname", "127.0.0.1", "--port", process.env.SMARTHIRE_TEST_PORT ?? "3217"], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:" + mock.server.address().port,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_mock", APP_ORIGIN: "http://127.0.0.1:" + (process.env.SMARTHIRE_TEST_PORT ?? "3217"),
    SUPABASE_RESUME_STORAGE_KEY: "sb_secret_mock", NEXT_TELEMETRY_DISABLED: "1" },
});
const [code] = await once(next, "exit");
mock.server.closeAllConnections();
mock.server.close();
process.exitCode = code ?? 1;

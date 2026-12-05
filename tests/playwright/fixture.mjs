import { spawn } from "node:child_process";
import { once } from "node:events";
import { createAuthMock } from "../auth/mock-supabase.mjs";

const mock = createAuthMock();
mock.server.listen(0, "127.0.0.1");
await once(mock.server, "listening");
const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3217"], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:" + mock.server.address().port,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_mock", APP_ORIGIN: "http://127.0.0.1:3217",
    SUPABASE_RESUME_STORAGE_KEY: "sb_secret_mock", NEXT_TELEMETRY_DISABLED: "1" },
});
const [code] = await once(next, "exit");
mock.server.closeAllConnections();
mock.server.close();
process.exitCode = code ?? 1;

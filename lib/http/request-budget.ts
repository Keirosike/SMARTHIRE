import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

type Operation = "resume-analysis" | "resume-upload" | "logo-upload";

export async function checkRequestBudget(client: SupabaseClient, operation: Operation) {
  const { data, error } = await client.rpc("consume_request_budget", { operation_name: operation });
  if (!error && data === true) return null;
  const limited = !error && data === false;
  return Response.json({
    error: limited ? "You reached the request limit. Try again later." : "This operation is temporarily unavailable. Try again later.",
  }, {
    status: limited ? 429 : 503,
    headers: { "Cache-Control": "private, no-store", ...(limited ? { "Retry-After": "600" } : {}) },
  });
}

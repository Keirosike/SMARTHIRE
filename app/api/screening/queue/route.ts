import { timingSafeEqual } from "node:crypto";
import { screenQueuedResume } from "@/lib/jobs/resume-screening";
import { resumeServiceClient } from "@/lib/applicant/resume-storage";

export const maxDuration = 60;

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const secret = process.env.SMARTHIRE_SCREENING_CRON_SECRET;
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + (secret ?? ""));
  if (!secret || secret.length < 32 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  }
  try {
    if (new URL(request.url).searchParams.get("mode") === "inventory") {
      const service = resumeServiceClient();
      if (!service) throw new Error("Unavailable");
      const { data, error } = await service.rpc("resume_cleanup_inventory");
      if (error) throw new Error("Inventory failed");
      return Response.json(data, { headers });
    }
    return Response.json({ processed: await screenQueuedResume() ? 1 : 0 }, { headers });
  } catch {
    return Response.json({ error: "Scheduled operation temporarily unavailable" }, { status: 503, headers });
  }
}

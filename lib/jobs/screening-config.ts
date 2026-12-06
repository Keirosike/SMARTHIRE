import "server-only";

export function resumeScreeningMode() {
  if (process.env.SMARTHIRE_FICTIONAL_SCREENING === "1") return "fictional";
  return process.env.SMARTHIRE_RESUME_SCREENING === "1" ? "enabled" : "disabled";
}

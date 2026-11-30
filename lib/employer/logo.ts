import "server-only";

import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { companyLogoBucket } from "./server";

export const logoMaxBytes = 2 * 1024 * 1024;
export const logoTypes = ["image/png", "image/jpeg", "image/webp"] as const;

export async function normalizeCompanyLogo(bytes: Buffer) {
  if (bytes.length === 0 || bytes.length > logoMaxBytes) return null;
  // Reject unsupported signatures before the image decoder processes the file.
  const isPng = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  const isJpeg = bytes.subarray(0, 3).toString("hex") === "ffd8ff";
  const isWebp = bytes.subarray(0, 4).toString("ascii") === "RIFF"
    && bytes.subarray(8, 12).toString("ascii") === "WEBP";
  if (!isPng && !isJpeg && !isWebp) return null;
  try {
    const img = sharp(bytes, { limitInputPixels: 16_000_000, failOn: "warning" });
    const { pages = 1 } = await img.metadata();
    if (pages > 1) return null;
    return await img.autoOrient().resize(512, 512, { fit: "inside", withoutEnlargement: true }).webp().toBuffer();
  } catch {
    return null;
  }
}

export function companyLogoServerStorage() {
  const key = process.env.SUPABASE_COMPANY_LOGO_STORAGE_KEY;
  if (!key) return null;
  return createClient(getSupabaseConfig().url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).storage.from(companyLogoBucket);
}

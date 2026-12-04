import { PDFDocument } from "pdf-lib";

export const resumeMaxBytes = 5 * 1024 * 1024;
export const resumeUploadMaxBytes = process.env.VERCEL === "1" ? 4 * 1024 * 1024 : resumeMaxBytes;
export const resumeMimeType = "application/pdf";

const pdfHeader = (value: string) => /^%PDF-\d\.\d/.test(value);

export async function hasPdfHeader(data: Blob) {
  return data.size > 0 && data.size <= resumeMaxBytes && pdfHeader(await data.slice(0, 8).text());
}

export async function isValidResume(bytes: Uint8Array) {
  if (bytes.length === 0 || bytes.length > resumeMaxBytes) return false;
  const decoder = new TextDecoder();
  if (!pdfHeader(decoder.decode(bytes.subarray(0, 8)))
    || !/%%EOF\s*$/.test(decoder.decode(bytes.subarray(-1024)))) return false;
  try {
    const pdf = await PDFDocument.load(bytes, { throwOnInvalidObject: true, updateMetadata: false });
    return pdf.getPageCount() > 0;
  } catch {
    return false;
  }
}

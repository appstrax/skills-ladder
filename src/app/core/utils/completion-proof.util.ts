import {
  CERTIFICATE_TYPES,
  MAX_CERTIFICATE_BYTES,
  SCREENSHOT_TYPES,
  type NewCompletionProof,
} from '@shared/learner-api';

// The browser's first check on proof, so mistakes show before uploading. The API checks again,
// including that a file really is the type it claims.
export const MAX_PROOF_BYTES = MAX_CERTIFICATE_BYTES;
export const PROOF_TYPES = CERTIFICATE_TYPES;

/** Why a certificate file can't be used, or null when it can. */
export function proofFileError(file: { type: string; size: number }): string | null {
  if (!PROOF_TYPES.includes(file.type)) return 'Upload the certificate as a PDF, PNG or JPEG.';
  if (file.size === 0) return 'That file is empty.';
  if (file.size > MAX_PROOF_BYTES) return 'The certificate must be 1 MB or smaller.';
  return null;
}

/** Why a proof link can't be used, or null when it can. Only web links, never scripts. */
export function proofLinkError(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Paste a link to your certificate or finished course.';
  try {
    const { protocol } = new URL(value);
    if (protocol === 'https:' || protocol === 'http:') return null;
  } catch {
    // not a URL
  }
  return 'Use the full link, starting with https://';
}

/** Why a screenshot can't be used as onboarding proof, or null when it can. */
export function screenshotError(file: { type: string; size: number }): string | null {
  if (!SCREENSHOT_TYPES.includes(file.type)) return 'Upload the screenshot as a PNG or JPEG.';
  if (file.size === 0) return 'That file is empty.';
  if (file.size > MAX_PROOF_BYTES) return 'The screenshot must be 1 MB or smaller.';
  return null;
}

/** A file's name, type and contents as base64, the way the API takes uploads. */
export function readFileAsBase64(
  file: File
): Promise<{ name: string; type: string; base64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      resolve({
        name: file.name,
        type: file.type,
        base64: dataUrl.slice(dataUrl.indexOf(',') + 1),
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Reads a checked certificate file into proof the API accepts. */
export async function readProofFile(file: File): Promise<NewCompletionProof> {
  return { kind: 'file', ...(await readFileAsBase64(file)) };
}

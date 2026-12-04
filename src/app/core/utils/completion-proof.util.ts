import {
  CERTIFICATE_TYPES,
  MAX_CERTIFICATE_BYTES,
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

/** Reads a checked certificate file into proof the API accepts. */
export function readProofFile(file: File): Promise<NewCompletionProof> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      resolve({ kind: 'file', name: file.name, type: file.type, base64 });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

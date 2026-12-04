import { describe, expect, it } from 'vitest';

import { MAX_PROOF_BYTES, proofFileError, proofLinkError } from './completion-proof.util';

describe('completion proof rules', () => {
  it('accepts PDF, PNG and JPEG certificates up to the size limit', () => {
    for (const type of ['application/pdf', 'image/png', 'image/jpeg']) {
      expect(proofFileError({ type, size: MAX_PROOF_BYTES })).toBeNull();
    }
  });

  it('refuses other file types, empty files and files over the limit', () => {
    expect(proofFileError({ type: 'image/svg+xml', size: 10 })).toMatch(/PDF, PNG or JPEG/);
    expect(proofFileError({ type: 'application/pdf', size: 0 })).toMatch(/empty/);
    expect(proofFileError({ type: 'application/pdf', size: MAX_PROOF_BYTES + 1 })).toMatch(/1 MB/);
  });

  it('accepts only http and https links', () => {
    expect(proofLinkError('https://udemy.com/certificate/UC-123')).toBeNull();
    expect(proofLinkError(' http://example.com/c ')).toBeNull();
    expect(proofLinkError('')).toMatch(/link/);
    expect(proofLinkError('not a url')).toMatch(/full link/);
    expect(proofLinkError('javascript:alert(1)')).toMatch(/full link/);
  });
});

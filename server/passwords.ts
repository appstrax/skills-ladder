import argon2 from 'argon2';

// OWASP-recommended argon2id settings (stronger than the minimum): 64 MiB, 3 passes, 1 lane.
const OPTIONS = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 } as const;

export function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain.normalize('NFKC'), OPTIONS);
}

/** True when `plain` matches `hash`. A malformed hash is a mismatch, never an exception. */
export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain.normalize('NFKC'));
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Burns the same time as a real check so a login for an unknown email takes as long as one for a
 * known email with the wrong password.
 */
export async function verifyAgainstDummy(plain: string): Promise<void> {
  dummyHash ??= hashPassword('dummy-password-for-timing-only');
  await verifyPassword(await dummyHash, plain);
}

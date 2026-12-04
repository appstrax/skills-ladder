import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isAllowedEmail,
  MESSAGES,
  normalizeEmail,
  normalizeUsername,
  validateName,
  validatePassword,
  validateSignup,
  validateUsername,
} from './auth-rules';

const DOMAINS = ['appstrax.tech'];
const ctx = { email: 'jane@appstrax.tech', firstName: 'Jane', lastName: 'Doe' };

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    assert.equal(normalizeEmail('  A@APPSTRAX.TECH '), 'a@appstrax.tech');
  });
});

describe('isAllowedEmail', () => {
  it('accepts the company domain after normalising', () => {
    assert.equal(isAllowedEmail(normalizeEmail('A@APPSTRAX.TECH'), DOMAINS), true);
    assert.equal(isAllowedEmail(normalizeEmail(' a@appstrax.tech '), DOMAINS), true);
  });

  it('accepts plus addressing on the company domain', () => {
    assert.equal(isAllowedEmail('jane+skills@appstrax.tech', DOMAINS), true);
  });

  it('rejects lookalike and other domains', () => {
    for (const email of [
      'a@appstrax.tech.evil.com',
      'a@evil.com@appstrax.tech',
      'a@sub.appstrax.tech',
      'a@evil.com',
      'appstrax.tech',
      '@appstrax.tech',
      'a@',
      '',
    ]) {
      assert.equal(isAllowedEmail(email, DOMAINS), false, email);
    }
  });
});

describe('validateName', () => {
  it('accepts apostrophes, hyphens, accents and spaces', () => {
    for (const name of ["O'Brien", 'Anne-Marie', 'José', 'Mary Jane', 'Zoë']) {
      assert.equal(validateName(name), null, name);
    }
  });

  it('rejects markup, empty and over-long names', () => {
    for (const name of [
      '<script>alert(1)</script>',
      '',
      '   ',
      'a'.repeat(81),
      'Jane1',
      'Ja\nne',
    ]) {
      assert.notEqual(validateName(name), null, JSON.stringify(name));
    }
  });

  it('ignores surrounding whitespace from copy and paste', () => {
    assert.equal(validateName(' Jane\n'), null);
  });
});

describe('validatePassword', () => {
  it('accepts strong passwords whatever their length', () => {
    assert.equal(validatePassword('x7#Qm2!vLp9z', ctx), null);
    assert.equal(validatePassword('correct horse battery staple', ctx), null);
    // Short but random is fine: there is no minimum length.
    assert.equal(validatePassword('Tr0ub4dor&3', ctx), null);
  });

  it('rejects guessable passwords even when they are long', () => {
    for (const weak of [
      'passwordpassword',
      'aaaaaaaaaaaaaaaaaaaa',
      'qwertyuiopasdfghjkl',
      '123456789012345678',
      'Password123!',
      'Summer2026!',
      'abcdefghijklmnop',
    ]) {
      assert.equal(validatePassword(weak, ctx), MESSAGES.passwordWeak, weak);
    }
  });

  it('rejects short, simple passwords with the same message', () => {
    assert.equal(validatePassword('a1b2c3', ctx), MESSAGES.passwordWeak);
    assert.equal(validatePassword('j7Hq!', ctx), MESSAGES.passwordWeak);
  });

  it('caps the length so the server never hashes huge input', () => {
    assert.equal(validatePassword('x'.repeat(129), ctx), MESSAGES.passwordLong);
    assert.equal(validatePassword('a'.repeat(10_000), ctx), MESSAGES.passwordLong);
  });

  it('rejects common passwords in any letter case', () => {
    assert.notEqual(validatePassword('password1234', ctx), null);
    assert.notEqual(validatePassword('PASSWORD1234', ctx), null);
  });

  it('rejects passwords containing the email local part, the name or the username', () => {
    assert.equal(validatePassword('x7#Qm2!jane9zLp', ctx), MESSAGES.passwordPersonal);
    assert.equal(validatePassword('x7#Qm2!DOE9zLp', ctx), MESSAGES.passwordPersonal);
    assert.equal(
      validatePassword('x7#Qm2!jd_cool9zLp', { ...ctx, username: 'jd_cool' }),
      MESSAGES.passwordPersonal
    );
  });

  it('ignores very short names, which would match almost anything', () => {
    assert.equal(validatePassword('x7#Qm2!vLp9z', { ...ctx, firstName: 'Al', lastName: 'Li' }), null);
  });

  it('rejects non-strings', () => {
    assert.notEqual(validatePassword(12345678901234 as unknown as string, ctx), null);
  });
});

describe('validateSignup', () => {
  const good = {
    firstName: 'Jane',
    lastName: 'Doe',
    username: ' Jane_D ',
    email: ' Jane@Appstrax.Tech ',
    password: 'x7#Qm2!vLp9z',
  };

  it('returns normalised values when valid', () => {
    const result = validateSignup(good, DOMAINS);
    assert.deepEqual(result, {
      ok: true,
      value: { ...good, username: 'jane_d', email: 'jane@appstrax.tech' },
    });
  });

  it('reports a bad username against username only', () => {
    const result = validateSignup({ ...good, username: 'a b' }, DOMAINS);
    assert.equal(result.ok, false);
    if (!result.ok) assert.deepEqual(Object.keys(result.errors), ['username']);
  });

  it('returns an error per missing field', () => {
    for (const input of [null, undefined, 'x', 42, [], {}]) {
      const result = validateSignup(input, DOMAINS);
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.deepEqual(Object.keys(result.errors).sort(), [
          'email',
          'firstName',
          'lastName',
          'password',
          'username',
        ]);
      }
    }
  });

  it('reports the domain error against email', () => {
    const result = validateSignup({ ...good, email: 'jane@evil.com' }, DOMAINS);
    assert.equal(result.ok, false);
    if (!result.ok) assert.deepEqual(Object.keys(result.errors), ['email']);
  });

  it('ignores unknown fields', () => {
    const result = validateSignup({ ...good, admin: true }, DOMAINS);
    assert.equal(result.ok, true);
    if (result.ok)
      assert.deepEqual(Object.keys(result.value).sort(), [
        'email',
        'firstName',
        'lastName',
        'password',
        'username',
      ]);
  });
});

describe('username rules', () => {
  it('accepts 3 to 20 letters, digits and underscores', () => {
    for (const name of ['abc', 'Jane_D', 'a1_', 'x'.repeat(20)]) {
      assert.equal(validateUsername(name), null, name);
    }
  });

  it('rejects too short, too long, spaces, symbols and non-strings', () => {
    for (const name of ['ab', 'x'.repeat(21), 'a b', 'jane!', 'jané', '', '   ']) {
      assert.notEqual(validateUsername(name), null, JSON.stringify(name));
    }
    assert.notEqual(validateUsername(42 as unknown as string), null);
  });

  it('trims then lowercases for storage and comparison', () => {
    assert.equal(normalizeUsername('  Jane_D '), 'jane_d');
  });
});

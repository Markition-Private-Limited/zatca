import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidVatNumber, isValidEmail, normalizeMobile, passwordProblem } from './validators.js';

test('accepts a valid 15-digit VAT starting and ending with 3', () => {
  assert.equal(isValidVatNumber('312345678901233'), true);
});

test('rejects VAT not starting with 3', () => {
  assert.equal(isValidVatNumber('412345678901233'), false);
});

test('rejects VAT not ending with 3', () => {
  assert.equal(isValidVatNumber('312345678901234'), false);
});

test('rejects VAT with wrong length', () => {
  assert.equal(isValidVatNumber('31234567890123'), false);
  assert.equal(isValidVatNumber('3123456789012333'), false);
});

test('rejects non-numeric VAT', () => {
  assert.equal(isValidVatNumber('3ABCDEFGHIJKL3'), false);
});

test('validates basic email shape', () => {
  assert.equal(isValidEmail('a@b.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
});

test('mobile numbers become one international number', () => {
  assert.equal(normalizeMobile('+966 50 123 4567'), '+966501234567');
  assert.equal(normalizeMobile('0501234567'), '+966501234567');
  assert.equal(normalizeMobile('501234567'), '+966501234567');
  assert.equal(normalizeMobile('00966501234567'), '+966501234567');
  assert.equal(normalizeMobile('٠٥٠١٢٣٤٥٦٧'), '+966501234567', 'Arabic digits');
  assert.equal(normalizeMobile('+971 50 123 4567'), '+971501234567');
  assert.equal(normalizeMobile('+44 7911 123456'), '+447911123456');
});

test('rejects numbers that are not real mobiles', () => {
  for (const bad of ['', 'abc', '12345', '+966 40 123 4567', '+9665012345', '+96650123456789', '0401234567', '+0123456789', '+1234', '++966501234567', null, undefined, 5]) {
    assert.equal(normalizeMobile(bad), null, String(bad));
  }
});

test('passwords need 8 to 72 characters with a letter and a number', () => {
  assert.equal(passwordProblem('abc12345'), null);
  assert.equal(passwordProblem('كلمةالمرور1'), null);
  assert.match(passwordProblem('abc123'), /at least 8/);
  assert.match(passwordProblem('abcdefgh'), /letter and one number/);
  assert.match(passwordProblem('12345678'), /letter and one number/);
  assert.match(passwordProblem('a1'.repeat(37)), /at most 72/);
  assert.match(passwordProblem(undefined), /at least 8/);
});

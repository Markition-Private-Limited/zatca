import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidVatNumber, isValidEmail } from './validators.js';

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

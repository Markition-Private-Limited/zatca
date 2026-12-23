import test from 'node:test';
import assert from 'node:assert/strict';
import { PERMISSIONS, ROLES } from './roles.js';

test('cashier cannot manage users, billing, settings, customers or items', () => {
  const p = PERMISSIONS[ROLES.CASHIER];
  assert.equal(p.users, 'none');
  assert.equal(p.billing, 'none');
  assert.equal(p.settings, 'none');
  assert.equal(p.customers, 'none');
  assert.equal(p.items, 'none');
});

test('cashier can only manage their own invoices', () => {
  assert.equal(PERMISSIONS[ROLES.CASHIER].invoices, 'manage_own');
});

test('viewer has no manage permission anywhere', () => {
  const p = PERMISSIONS[ROLES.VIEWER];
  for (const key of Object.keys(p)) {
    assert.notEqual(p[key], 'manage');
    assert.notEqual(p[key], 'manage_all');
    assert.notEqual(p[key], 'manage_own');
  }
});

test('accountant cannot manage users or billing', () => {
  const p = PERMISSIONS[ROLES.ACCOUNTANT];
  assert.equal(p.users, 'none');
  assert.equal(p.billing, 'none');
});

test('owner has full access everywhere', () => {
  const p = PERMISSIONS[ROLES.OWNER];
  for (const key of Object.keys(p)) {
    assert.notEqual(p[key], 'none');
  }
});

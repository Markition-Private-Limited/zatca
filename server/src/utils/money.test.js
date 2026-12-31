import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeDocument } from './money.js';

const std = (quantity, unitPrice, discount = 0) => ({ quantity, unitPrice, discount, vatCategory: 'standard' });

describe('Money: rounding follows ZATCA’s XML Implementation Standard', () => {
  it('line VAT comes from the unrounded line amount: 1.5 x 0.333 -> line VAT 0.07 (net 0.50)', () => {
    const { lineFigures } = computeDocument([std(1.5, 0.333)], 15);
    assert.equal(lineFigures[0].taxableAmount, 0.5);
    assert.equal(lineFigures[0].vatAmount, 0.07);
    assert.equal(lineFigures[0].lineTotal, 0.57);
  });

  it('category VAT is round(taxable x rate), not the sum of rounded line VATs', () => {
    const ten = computeDocument(Array.from({ length: 10 }, () => std(1, 0.03)), 15);
    assert.equal(ten.totals.subtotal, 0.3);
    assert.equal(ten.totals.totalVat, 0.05); // lines alone would add up to 0.00
    assert.equal(ten.totals.grandTotal, 0.35);
    const thirty = computeDocument(Array.from({ length: 30 }, () => std(1, 0.07)), 15);
    assert.equal(thirty.totals.subtotal, 2.1);
    assert.equal(thirty.totals.totalVat, 0.32); // lines alone would add up to 0.30
  });

  it('total VAT is the sum of the category VATs and the grand total adds up', () => {
    const lines = [std(1.5, 19.999, 0.5), { quantity: 46, unitPrice: 0.333, discount: 0, vatCategory: 'zero_rated' }, std(2, 0.03)];
    const { totals } = computeDocument(lines, 15);
    const sum = Object.values(totals.byCategory).reduce((s, c) => s + Math.round(c.vat * 100), 0);
    assert.equal(Math.round(totals.totalVat * 100), sum);
    assert.equal(Math.round(totals.grandTotal * 100), Math.round(totals.subtotal * 100) + Math.round(totals.totalVat * 100));
  });

  it('rounds half up on the third decimal', () => {
    assert.equal(computeDocument([std(1, 0.5)], 15).totals.totalVat, 0.08); // 0.075 -> 0.08
    assert.equal(computeDocument([std(1, 100.05)], 15).lineFigures[0].vatAmount, 15.01); // 15.0075 -> 15.01
  });
});

import { Item } from '../models/Item.js';
import { Invoice } from '../models/Invoice.js';
import { ALL_VAT_CATEGORIES, VAT_CATEGORIES, EXEMPTION_REASONS } from '../constants/vat.js';
import { getVatSettings } from '../utils/platformSettings.js';
import { str, isObjectId, escapeRegex, validationFailed } from '../utils/http.js';

// Every query below carries the signed-in user's companyId, taken from the server-side user record
// (never from the request), so a company can only ever reach its own items.

const reasonOf = (code) => EXEMPTION_REASONS.find((r) => r.code === code) || null;

// The rate comes from the one central platform setting, never from the item.
const rateOf = (item, standardRate) => (item.vatCategory === VAT_CATEGORIES.STANDARD ? standardRate : 0);

const toJson = (i, standardRate, inUse = false) => ({
  id: String(i._id),
  nameEn: i.nameEn,
  nameAr: i.nameAr,
  description: i.description,
  category: i.category,
  code: i.code,
  unit: i.unit,
  unitPrice: i.unitPrice,
  vatCategory: i.vatCategory,
  exemptionReasonCode: i.exemptionReasonCode,
  exemptionReason: reasonOf(i.exemptionReasonCode),
  vatRate: rateOf(i, standardRate),
  isActive: i.isActive,
  inUse, // already used on an invoice: it can then only be deactivated, never deleted
  createdAt: i.createdAt,
  updatedAt: i.updatedAt,
});

function readItem(body = {}) {
  const f = {};
  const data = {
    nameEn: str(body.nameEn),
    nameAr: str(body.nameAr),
    description: str(body.description),
    category: str(body.category) || 'Services',
    code: str(body.code),
    unit: str(body.unit),
    vatCategory: str(body.vatCategory),
    exemptionReasonCode: str(body.exemptionReasonCode),
  };

  if (!data.nameEn && !data.nameAr) f.nameEn = 'Enter a name in English or Arabic.';
  for (const k of ['nameEn', 'nameAr']) if (data[k].length > 200) f[k] = 'This is too long.';
  if (data.description.length > 500) f.description = 'This is too long.';
  if (!['Services', 'Goods'].includes(data.category)) f.category = 'Choose services or goods.';
  if (data.code.length > 50) f.code = 'This is too long.';
  if (data.unit.length > 30) f.unit = 'This is too long.';

  // unit price in SAR, excluding VAT: a plain non-negative number (a numeric string is fine)
  const raw = body.unitPrice;
  const price = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(price) || price < 0 || price > 1e9) f.unitPrice = 'Enter a unit price of 0 or more.';
  else data.unitPrice = Math.round(price * 100) / 100;

  if (!ALL_VAT_CATEGORIES.includes(data.vatCategory)) {
    f.vatCategory = 'Choose a VAT category.';
  } else if (data.vatCategory === VAT_CATEGORIES.STANDARD) {
    data.exemptionReasonCode = ''; // a standard-rated item has no exemption reason
  } else if (!data.exemptionReasonCode) {
    f.exemptionReasonCode = 'Choose the exemption reason.';
  } else if (reasonOf(data.exemptionReasonCode)?.category !== data.vatCategory) {
    // only ZATCA's own codes for that category are accepted - nothing free-typed
    f.exemptionReasonCode = 'Choose a reason from the list for this VAT category.';
  }

  return { data, fields: f };
}

async function findOwn(req) {
  if (!isObjectId(req.params.id)) return null;
  return Item.findOne({ _id: req.params.id, companyId: req.user.companyId });
}

const isUsed = (companyId, itemId) => Invoice.exists({ companyId, itemIds: itemId }).then(Boolean);

const notFound = (res) => res.status(404).json({ error: 'Item not found.' });
const duplicateCode = (res) => validationFailed(res, { code: 'This item code is already used in your company.' });

// When the code is left blank, use the next free one: SRV-001 for services, PRD-001 for goods.
async function nextCode(companyId, category) {
  const prefix = category === 'Goods' ? 'PRD' : 'SRV';
  const existing = await Item.find({ companyId, code: new RegExp(`^${prefix}-\\d+$`, 'i') }, { code: 1 });
  const highest = existing.reduce((max, i) => Math.max(max, Number(i.code.split('-')[1])), 0);
  return `${prefix}-${String(highest + 1).padStart(3, '0')}`;
}

export async function listItems(req, res) {
  const filter = { companyId: req.user.companyId };
  const status = str(req.query.status);
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;
  const category = str(req.query.category);
  if (['Services', 'Goods'].includes(category)) filter.category = category;

  const q = str(req.query.q);
  if (q) {
    const re = new RegExp(escapeRegex(q.slice(0, 100)), 'i');
    filter.$or = ['nameEn', 'nameAr', 'code', 'description'].map((k) => ({ [k]: re }));
  }

  const [items, { standardRate }, used] = await Promise.all([
    Item.find(filter).sort({ nameEn: 1, nameAr: 1, _id: 1 }).limit(5000),
    getVatSettings(),
    Invoice.distinct('itemIds', { companyId: req.user.companyId }),
  ]);
  const usedIds = new Set(used.map(String));
  res.json({ items: items.map((i) => toJson(i, standardRate, usedIds.has(String(i._id)))) });
}

// Active items only, for adding to a new invoice (open to anyone who can create invoices, cashiers included).
export async function pickItems(req, res) {
  const filter = { companyId: req.user.companyId, isActive: true };
  const q = str(req.query.q);
  if (q) {
    const re = new RegExp(escapeRegex(q.slice(0, 100)), 'i');
    filter.$or = ['nameEn', 'nameAr', 'code'].map((k) => ({ [k]: re }));
  }
  const [items, { standardRate }] = await Promise.all([
    Item.find(filter).sort({ nameEn: 1, nameAr: 1, _id: 1 }).limit(100),
    getVatSettings(),
  ]);
  res.json({ items: items.map((i) => toJson(i, standardRate)) });
}

export async function getItem(req, res) {
  const item = await findOwn(req);
  if (!item) return notFound(res);
  const { standardRate } = await getVatSettings();
  res.json({ item: toJson(item, standardRate, await isUsed(req.user.companyId, item._id)) });
}

export async function createItem(req, res) {
  const { data, fields } = readItem(req.body);
  if (Object.keys(fields).length) return validationFailed(res, fields);

  const { standardRate } = await getVatSettings();
  const companyId = req.user.companyId;
  const generate = !data.code;

  // a generated code can collide with one created at the same moment, so try a few times
  for (let attempt = 0; attempt < 5; attempt++) {
    if (generate) data.code = await nextCode(companyId, data.category);
    try {
      const item = await Item.create({ ...data, companyId });
      return res.status(201).json({ item: toJson(item, standardRate) });
    } catch (err) {
      if (err.code !== 11000) throw err;
      if (!generate) return duplicateCode(res);
    }
  }
  res.status(409).json({ error: 'Could not choose a free item code. Please try again.' });
}

export async function updateItem(req, res) {
  const item = await findOwn(req);
  if (!item) return notFound(res);

  const { data, fields } = readItem(req.body);
  if (!data.code) fields.code = 'Enter an item code.';
  if (Object.keys(fields).length) return validationFailed(res, fields);

  item.set(data); // isActive and companyId are never taken from the body
  try {
    await item.save();
  } catch (err) {
    if (err.code === 11000) return duplicateCode(res);
    throw err;
  }
  const { standardRate } = await getVatSettings();
  res.json({ item: toJson(item, standardRate, await isUsed(req.user.companyId, item._id)) });
}

async function setActive(req, res, isActive) {
  const item = await Item.findOneAndUpdate(
    isObjectId(req.params.id) ? { _id: req.params.id, companyId: req.user.companyId } : { _id: null },
    { isActive },
    { new: true }
  );
  if (!item) return notFound(res);
  const { standardRate } = await getVatSettings();
  res.json({ item: toJson(item, standardRate, await isUsed(req.user.companyId, item._id)) });
}
export const deactivateItem = (req, res) => setActive(req, res, false);
export const reactivateItem = (req, res) => setActive(req, res, true);

export async function deleteItem(req, res) {
  const item = await findOwn(req);
  if (!item) return notFound(res);

  if (await isUsed(req.user.companyId, item._id)) {
    return res.status(409).json({ error: 'This item is already used on an invoice, so it can only be deactivated.' });
  }
  await Item.deleteOne({ _id: item._id, companyId: req.user.companyId });
  res.json({ ok: true });
}

import crypto from 'node:crypto';
import { DOMParser } from '@xmldom/xmldom';
import { C14nCanonicalization } from 'xml-crypto';

// The invoice as ZATCA's XML: UBL 2.1 with the ZATCA profile ("ZATCA Electronic Invoice XML Implementation Standard").
// This file builds the unsigned text and works out the invoice hash. sign.js adds the signature and the QR code.

export const NS = {
  invoice: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
  cac: 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
  cbc: 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
  ext: 'urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2',
};

// the first invoice of a chain has no earlier one: ZATCA gives its "previous hash" as the SHA-256 of "0"
// (XML Implementation Standard, BR-KSA-27)
export const FIRST_PREVIOUS_HASH = 'NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ==';

export const DOC_CODES = Object.freeze({ invoice: '388', credit_note: '381', debit_note: '383' });
export const SUBTYPE = Object.freeze({ standard: '0100000', simplified: '0200000' });
const CATEGORY_CODE = Object.freeze({ standard: 'S', zero_rated: 'Z', exempt: 'E' });

export const esc = (v) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const amt = (n) => Number(n || 0).toFixed(2);
const money = (n) => `<cbc:__ currencyID="SAR">${amt(n)}</cbc:__>`;
// unit prices keep their own decimals (the standard sets no limit on them); every other amount has 2
const price = (n) => { const s = String(Number(n || 0)); return /\.\d{3,}/.test(s) ? Number(n).toFixed(Math.min(4, (s.split('.')[1] || '').length)) : amt(n); };
const el = (name, n, kind) => (kind === 'price' ? `<cbc:${name} currencyID="SAR">${price(n)}</cbc:${name}>` : money(n).replace(/__/g, name));

const pad = (n) => String(n).padStart(2, '0');
// Date and time are written in UTC, with no zone letter (as in ZATCA's samples); the QR code carries the same instant
export function issueDateTime(date) {
  const d = new Date(date);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`,
  };
}

function address(a = {}) {
  return `<cac:PostalAddress>
                <cbc:StreetName>${esc(a.streetName)}</cbc:StreetName>
                <cbc:BuildingNumber>${esc(a.buildingNumber)}</cbc:BuildingNumber>
                ${a.additionalNumber ? `<cbc:PlotIdentification>${esc(a.additionalNumber)}</cbc:PlotIdentification>
                ` : ''}<cbc:CitySubdivisionName>${esc(a.district)}</cbc:CitySubdivisionName>
                <cbc:CityName>${esc(a.city)}</cbc:CityName>
                <cbc:PostalZone>${esc(a.postalCode)}</cbc:PostalZone>
                <cac:Country>
                    <cbc:IdentificationCode>${esc(a.country || 'SA')}</cbc:IdentificationCode>
                </cac:Country>
            </cac:PostalAddress>`;
}

const partyName = (p) => p.nameAr || p.nameEn || '';

function supplier(p) {
  return `<cac:AccountingSupplierParty>
        <cac:Party>
            <cac:PartyIdentification>
                <cbc:ID schemeID="CRN">${esc(p.crNumber)}</cbc:ID>
            </cac:PartyIdentification>
            ${address(p.address)}
            <cac:PartyTaxScheme>
                <cbc:CompanyID>${esc(p.vatNumber)}</cbc:CompanyID>
                <cac:TaxScheme>
                    <cbc:ID>VAT</cbc:ID>
                </cac:TaxScheme>
            </cac:PartyTaxScheme>
            <cac:PartyLegalEntity>
                <cbc:RegistrationName>${esc(partyName(p))}</cbc:RegistrationName>
            </cac:PartyLegalEntity>
        </cac:Party>
    </cac:AccountingSupplierParty>`;
}

function customer(p = {}) {
  const hasAddress = p.address && (p.address.streetName || p.address.city);
  const id = p.idNumber ? `<cac:PartyIdentification>
                <cbc:ID schemeID="${esc(p.idType || 'OTH')}">${esc(p.idNumber)}</cbc:ID>
            </cac:PartyIdentification>
            ` : '';
  const vat = p.vatNumber ? `<cac:PartyTaxScheme>
                <cbc:CompanyID>${esc(p.vatNumber)}</cbc:CompanyID>
                <cac:TaxScheme>
                    <cbc:ID>VAT</cbc:ID>
                </cac:TaxScheme>
            </cac:PartyTaxScheme>
            ` : '';
  const name = partyName(p)
    ? `<cac:PartyLegalEntity>
                <cbc:RegistrationName>${esc(partyName(p))}</cbc:RegistrationName>
            </cac:PartyLegalEntity>`
    : '';
  return `<cac:AccountingCustomerParty>
        <cac:Party>
            ${id}${hasAddress ? `${address(p.address)}
            ` : ''}${vat}${name}
        </cac:Party>
    </cac:AccountingCustomerParty>`;
}

// tax subtotals: one per category (and per exemption reason, and rate)
function taxSubtotals(lines) {
  const groups = new Map();
  for (const l of lines) {
    const key = `${l.vatCategory}|${l.exemptionReasonCode || ''}|${Number(l.vatRate)}`;
    const g = groups.get(key) || { l, taxable: 0, vat: 0 };
    g.taxable += Math.round(Number(l.taxableAmount) * 100);
    groups.set(key, g);
  }
  return [...groups.values()].map(({ l, taxable }) => {
    // BT-117 = round(category taxable x rate), not the sum of the rounded line VATs (XML Implementation Standard, ch. 10)
    const vat = Math.round(Number(((taxable * Number(l.vatRate)) / 100).toFixed(6)));
    const reason = l.vatCategory === 'standard' ? '' : `
                    ${l.exemptionReasonCode ? `<cbc:TaxExemptionReasonCode>${esc(l.exemptionReasonCode)}</cbc:TaxExemptionReasonCode>` : ''}
                    ${l.exemptionReasonEn ? `<cbc:TaxExemptionReason>${esc(l.exemptionReasonEn)}</cbc:TaxExemptionReason>` : ''}`;
    return `<cac:TaxSubtotal>
            ${el('TaxableAmount', taxable / 100)}
            ${el('TaxAmount', vat / 100)}
            <cac:TaxCategory>
                <cbc:ID>${CATEGORY_CODE[l.vatCategory]}</cbc:ID>
                <cbc:Percent>${amt(l.vatRate)}</cbc:Percent>${reason}
                <cac:TaxScheme>
                    <cbc:ID>VAT</cbc:ID>
                </cac:TaxScheme>
            </cac:TaxCategory>
        </cac:TaxSubtotal>`;
  }).join('\n        ');
}

function invoiceLine(l, i) {
  const discount = Number(l.discount) > 0
    ? `<cac:AllowanceCharge>
            <cbc:ChargeIndicator>false</cbc:ChargeIndicator>
            <cbc:AllowanceChargeReason>discount</cbc:AllowanceChargeReason>
            ${el('Amount', l.discount)}
        </cac:AllowanceCharge>
        ` : '';
  return `<cac:InvoiceLine>
        <cbc:ID>${i + 1}</cbc:ID>
        <cbc:InvoicedQuantity unitCode="${esc(l.unit && /^[A-Z0-9]{2,3}$/.test(l.unit) ? l.unit : 'PCE')}">${Number(l.quantity)}</cbc:InvoicedQuantity>
        ${el('LineExtensionAmount', l.taxableAmount)}
        ${discount}<cac:TaxTotal>
            ${el('TaxAmount', l.vatAmount)}
            ${el('RoundingAmount', l.lineTotal)}
        </cac:TaxTotal>
        <cac:Item>
            <cbc:Name>${esc(l.nameAr || l.nameEn)}</cbc:Name>
            <cac:ClassifiedTaxCategory>
                <cbc:ID>${CATEGORY_CODE[l.vatCategory]}</cbc:ID>
                <cbc:Percent>${amt(l.vatRate)}</cbc:Percent>
                <cac:TaxScheme>
                    <cbc:ID>VAT</cbc:ID>
                </cac:TaxScheme>
            </cac:ClassifiedTaxCategory>
        </cac:Item>
        <cac:Price>
            ${el('PriceAmount', l.unitPrice, 'price')}
        </cac:Price>
    </cac:InvoiceLine>`;
}

// doc: the issued document's data (what the Invoice model holds). parts: the blocks signing fills in.
export function buildInvoiceXml(doc, { icv, previousHash, extensions, qr, signatureBlock = true }) {
  const { date, time } = issueDateTime(doc.issuedAt);
  const isNote = doc.docType === 'credit_note' || doc.docType === 'debit_note';
  const standard = doc.invoiceType === 'standard';
  const total = doc.totals;
  const supplyDate = standard
    ? `<cac:Delivery>
        <cbc:ActualDeliveryDate>${date}</cbc:ActualDeliveryDate>
        <cbc:LatestDeliveryDate>${date}</cbc:LatestDeliveryDate>
    </cac:Delivery>
    ` : '';
  // credit and debit notes say which invoice they belong to and why (KSA-10)
  const billingRef = isNote
    ? `<cac:BillingReference>
        <cac:InvoiceDocumentReference>
            <cbc:ID>${esc(doc.originalNumber)}</cbc:ID>
        </cac:InvoiceDocumentReference>
    </cac:BillingReference>
    ` : '';
  const payment = isNote
    ? `<cac:PaymentMeans>
        <cbc:PaymentMeansCode>10</cbc:PaymentMeansCode>
        <cbc:InstructionNote>${esc(doc.reason)}</cbc:InstructionNote>
    </cac:PaymentMeans>
    ` : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Invoice xmlns="${NS.invoice}" xmlns:cac="${NS.cac}" xmlns:cbc="${NS.cbc}" xmlns:ext="${NS.ext}">
    <ext:UBLExtensions>${extensions}</ext:UBLExtensions>
    <cbc:ProfileID>reporting:1.0</cbc:ProfileID>
    <cbc:ID>${esc(doc.number)}</cbc:ID>
    <cbc:UUID>${esc(doc.uuid)}</cbc:UUID>
    <cbc:IssueDate>${date}</cbc:IssueDate>
    <cbc:IssueTime>${time}</cbc:IssueTime>
    <cbc:InvoiceTypeCode name="${SUBTYPE[doc.invoiceType]}">${DOC_CODES[doc.docType]}</cbc:InvoiceTypeCode>
    <cbc:DocumentCurrencyCode>SAR</cbc:DocumentCurrencyCode>
    <cbc:TaxCurrencyCode>SAR</cbc:TaxCurrencyCode>
    ${billingRef}<cac:AdditionalDocumentReference>
        <cbc:ID>ICV</cbc:ID>
        <cbc:UUID>${Number(icv)}</cbc:UUID>
    </cac:AdditionalDocumentReference>
    <cac:AdditionalDocumentReference>
        <cbc:ID>PIH</cbc:ID>
        <cac:Attachment>
            <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${esc(previousHash)}</cbc:EmbeddedDocumentBinaryObject>
        </cac:Attachment>
    </cac:AdditionalDocumentReference>
    <cac:AdditionalDocumentReference>
        <cbc:ID>QR</cbc:ID>
        <cac:Attachment>
            <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${qr}</cbc:EmbeddedDocumentBinaryObject>
        </cac:Attachment>
    </cac:AdditionalDocumentReference>
    <cac:Signature>
        <cbc:ID>urn:oasis:names:specification:ubl:signature:Invoice</cbc:ID>
        <cbc:SignatureMethod>urn:oasis:names:specification:ubl:dsig:enveloped:xades</cbc:SignatureMethod>
    </cac:Signature>
    ${supplier(doc.seller)}
    ${customer(doc.buyer)}
    ${supplyDate}${payment}<cac:TaxTotal>
        ${el('TaxAmount', total.totalVat)}
    </cac:TaxTotal>
    <cac:TaxTotal>
        ${el('TaxAmount', total.totalVat)}
        ${taxSubtotals(doc.lines)}
    </cac:TaxTotal>
    <cac:LegalMonetaryTotal>
        ${el('LineExtensionAmount', total.subtotal)}
        ${el('TaxExclusiveAmount', total.subtotal)}
        ${el('TaxInclusiveAmount', total.grandTotal)}
        ${el('AllowanceTotalAmount', 0)}
        ${el('PrepaidAmount', 0)}
        ${el('PayableAmount', total.grandTotal)}
    </cac:LegalMonetaryTotal>
    ${doc.lines.map(invoiceLine).join('\n    ')}
</Invoice>`;
}

// ---- the invoice hash
// Remove the UBLExtensions block, the cac:Signature block and the QR reference; canonicalize what is left (C14N);
// SHA-256 it; Base64 the result. (Security Features Implementation Standards, "Previous invoice hash specification",
// and XML Implementation Standard BR-KSA-27.)
// xml-crypto only has C14N 1.0. It writes exactly the same bytes as C14N 1.1 for these documents, which carry
// no xml:base, xml:id or other inherited xml: attributes.
const c14n = new C14nCanonicalization();

export function parseXml(xml) {
  return new DOMParser().parseFromString(xml, 'text/xml');
}

export function canonicalHashBytes(xml) {
  const dom = parseXml(xml);
  const root = dom.documentElement;
  const drop = [];
  for (const n of Array.from(root.childNodes)) {
    if (n.nodeType !== 1) continue;
    if (n.nodeName === 'ext:UBLExtensions' || n.nodeName === 'cac:Signature') drop.push(n);
    if (n.nodeName === 'cac:AdditionalDocumentReference') {
      const id = Array.from(n.childNodes).find((c) => c.nodeName === 'cbc:ID');
      if (id && id.textContent === 'QR') drop.push(n);
    }
  }
  for (const n of drop) root.removeChild(n);
  const canonical = c14n.process(root, {});
  return crypto.createHash('sha256').update(canonical, 'utf8').digest();
}

export const invoiceHash = (xml) => canonicalHashBytes(xml).toString('base64');

import crypto from 'node:crypto';
import { NS, buildInvoiceXml, canonicalHashBytes } from './xml.js';
import { buildPhase2Qr } from './qr.js';
import { certificateInfo } from './x509.js';

// Signs an invoice the way ZATCA describes: an enveloped XAdES signature inside ext:UBLExtensions, ECDSA with SHA-256,
// plus the Phase 2 QR code.
//
// Choices to check against ZATCA's own SDK validator (see README "ZATCA Phase 2" - open points):
//  - the signature is made over the invoice hash (the QR's tag 7 is "the ECDSA signature of the XML hash")
//  - the SignedProperties digest and the certificate digest are the SHA-256 in hex, then Base64 of that text
//  - the SignedProperties are digested exactly as written into the document
//  - the issuer name is written most specific part first, parts separated by ", "
const DS = 'http://www.w3.org/2000/09/xmldsig#';
const XADES = 'http://uri.etsi.org/01903/v1.3.2#';

const sha256 = (data) => crypto.createHash('sha256').update(data).digest();
const hexBase64 = (data) => Buffer.from(sha256(data).toString('hex')).toString('base64');
// the SDK writes the signing time as yyyy-MM-dd'T'HH:mm:ss (no zone letter); we write it in UTC
const isoSeconds = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, '');

// The signature blocks are laid out exactly as ZATCA's SDK lays them out (its own template, ubl.xml).
// The SignedProperties digest is taken over the text the SDK's validator reads back: the element on its own, with
// xmlns:xades on the element, xmlns:ds on every ds: element (namespace first, then attributes), and the empty
// DigestMethod written as a self-closing tag. forHash = true writes that form; false writes the form placed in the document.
function signedPropertiesXml({ signingTime, certDigest, issuerName, serial }, forHash) {
  const ds = forHash ? ` xmlns:ds="${DS}"` : '';
  const xs = forHash ? ` xmlns:xades="${XADES}"` : '';
  return `<xades:SignedProperties${xs} Id="xadesSignedProperties">
                                    <xades:SignedSignatureProperties>
                                        <xades:SigningTime>${signingTime}</xades:SigningTime>
                                        <xades:SigningCertificate>
                                            <xades:Cert>
                                                <xades:CertDigest>
                                                    <ds:DigestMethod${ds} Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
                                                    <ds:DigestValue${ds}>${certDigest}</ds:DigestValue>
                                                </xades:CertDigest>
                                                <xades:IssuerSerial>
                                                    <ds:X509IssuerName${ds}>${issuerName}</ds:X509IssuerName>
                                                    <ds:X509SerialNumber${ds}>${serial}</ds:X509SerialNumber>
                                                </xades:IssuerSerial>
                                            </xades:Cert>
                                        </xades:SigningCertificate>
                                    </xades:SignedSignatureProperties>
                                </xades:SignedProperties>`;
}

function extensionsXml({ invoiceDigest, propsDigest, signatureValue, certificate, signedProperties }) {
  return `
    <ext:UBLExtension>
        <ext:ExtensionURI>urn:oasis:names:specification:ubl:dsig:enveloped:xades</ext:ExtensionURI>
        <ext:ExtensionContent>
            <sig:UBLDocumentSignatures xmlns:sac="urn:oasis:names:specification:ubl:schema:xsd:SignatureAggregateComponents-2" xmlns:sbc="urn:oasis:names:specification:ubl:schema:xsd:SignatureBasicComponents-2" xmlns:sig="urn:oasis:names:specification:ubl:schema:xsd:CommonSignatureComponents-2">
                <sac:SignatureInformation>
                    <cbc:ID>urn:oasis:names:specification:ubl:signature:1</cbc:ID>
                    <sbc:ReferencedSignatureID>urn:oasis:names:specification:ubl:signature:Invoice</sbc:ReferencedSignatureID>
                    <ds:Signature Id="signature" xmlns:ds="${DS}">
                        <ds:SignedInfo>
                            <ds:CanonicalizationMethod Algorithm="http://www.w3.org/2006/12/xml-c14n11"/>
                            <ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256"/>
                            <ds:Reference Id="invoiceSignedData" URI="">
                                <ds:Transforms>
                                    <ds:Transform Algorithm="http://www.w3.org/TR/1999/REC-xpath-19991116">
                                        <ds:XPath>not(//ancestor-or-self::ext:UBLExtensions)</ds:XPath>
                                    </ds:Transform>
                                    <ds:Transform Algorithm="http://www.w3.org/TR/1999/REC-xpath-19991116">
                                        <ds:XPath>not(//ancestor-or-self::cac:Signature)</ds:XPath>
                                    </ds:Transform>
                                    <ds:Transform Algorithm="http://www.w3.org/TR/1999/REC-xpath-19991116">
                                        <ds:XPath>not(//ancestor-or-self::cac:AdditionalDocumentReference[cbc:ID='QR'])</ds:XPath>
                                    </ds:Transform>
                                    <ds:Transform Algorithm="http://www.w3.org/2006/12/xml-c14n11"/>
                                </ds:Transforms>
                                <ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
                                <ds:DigestValue>${invoiceDigest}</ds:DigestValue>
                            </ds:Reference>
                            <ds:Reference Type="http://www.w3.org/2000/09/xmldsig#SignatureProperties" URI="#xadesSignedProperties">
                                <ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
                                <ds:DigestValue>${propsDigest}</ds:DigestValue>
                            </ds:Reference>
                        </ds:SignedInfo>
                        <ds:SignatureValue>${signatureValue}</ds:SignatureValue>
                        <ds:KeyInfo>
                            <ds:X509Data>
                                <ds:X509Certificate>${certificate}</ds:X509Certificate>
                            </ds:X509Data>
                        </ds:KeyInfo>
                        <ds:Object>
                            <xades:QualifyingProperties Target="signature" xmlns:xades="${XADES}">
                                ${signedProperties}
                            </xades:QualifyingProperties>
                        </ds:Object>
                    </ds:Signature>
                </sac:SignatureInformation>
            </sig:UBLDocumentSignatures>
        </ext:ExtensionContent>
    </ext:UBLExtension>
`;
}

// doc: the issued document. material: { privateKeyPem, certificate } (the certificate in Base64).
// Returns what is stored on the document: the signed XML, its hash, and the QR code.
export function signInvoice(doc, { privateKeyPem, certificate, icv, previousHash, signingTime = new Date() }) {
  const cert = certificateInfo(certificate);
  const sellerName = doc.seller.nameAr || doc.seller.nameEn;

  // 1. the hash does not depend on the three blocks that are filled in afterwards, so work it out on a template
  const template = buildInvoiceXml(doc, { icv, previousHash, extensions: '', qr: '' });
  const hashBytes = canonicalHashBytes(template);
  const invoiceDigest = hashBytes.toString('base64');

  // 2. the signature, made over the hash
  const signatureBytes = crypto.sign('sha256', hashBytes, privateKeyPem); // DER encoded ECDSA
  const signatureValue = signatureBytes.toString('base64');

  // 3. the signed properties and their digest
  const props = { signingTime: isoSeconds(signingTime), certDigest: hexBase64(cert.base64), issuerName: cert.issuerName, serial: cert.serialDecimal };
  const signedProperties = signedPropertiesXml(props, false);
  const propsDigest = hexBase64(signedPropertiesXml(props, true));

  // 4. the QR code (a simplified invoice and its notes also carry the certificate's own signature, tag 9)
  const qr = buildPhase2Qr({
    sellerName,
    vatNumber: doc.seller.vatNumber,
    issuedAt: doc.issuedAt,
    grandTotal: doc.totals.grandTotal,
    totalVat: doc.totals.totalVat,
    hash: invoiceDigest,
    signature: signatureValue,
    publicKeyDer: cert.publicKeyDer,
    certificateSignature: doc.invoiceType === 'simplified' ? cert.signatureBytes : null,
  });

  const xml = buildInvoiceXml(doc, {
    icv,
    previousHash,
    qr,
    extensions: extensionsXml({ invoiceDigest, propsDigest, signatureValue, certificate: cert.base64, signedProperties }),
  });
  return { xml, hash: invoiceDigest, qr, signature: signatureValue };
}

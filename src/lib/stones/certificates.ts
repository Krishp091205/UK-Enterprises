// Gem certificates (19 Dec). Sellers name the lab and report number of the PDF they upload; the admin compares
// both with the PDF before verifying, so a "Certified" badge only shows on stones that passed that check.
// The lab list and number rule match the stones_cert_details check in migration 0021.

export const CERT_LABS = ['GIA', 'IGI', 'HRD', 'GRS', 'SSEF', 'GUBELIN', 'AGL', 'LOTUS', 'GII', 'GTL', 'OTHER'] as const
export type CertLab = (typeof CERT_LABS)[number]

export const CERT_LAB_NAMES: Record<CertLab, string> = {
  GIA: 'GIA',
  IGI: 'IGI',
  HRD: 'HRD Antwerp',
  GRS: 'GRS',
  SSEF: 'SSEF',
  GUBELIN: 'Gübelin',
  AGL: 'AGL',
  LOTUS: 'Lotus Gemology',
  GII: 'Gemological Institute of India',
  GTL: 'GJEPC Gem Testing Laboratory',
  OTHER: 'Other lab',
}

/** Report numbers as labs print them: letters, digits, spaces, dots, slashes and dashes, up to 40 characters. */
export const CERT_NUMBER = /^[A-Za-z0-9][A-Za-z0-9 ./-]{0,39}$/

/** Certificates (file and report number) are for approved buyers and admins only, never signed-out visitors
 *  (spec, 0020), and never sellers: a seller is a supplier, not a viewer of other sellers' certificates. */
export function canSeeCertificate(profile: { status: string; role?: string } | null | undefined): boolean {
  return profile?.status === 'approved' && profile.role !== 'seller'
}

/** True when the first bytes are the "%PDF-" every PDF file starts with. */
export function looksLikePdf(head: Uint8Array): boolean {
  return head.length >= 5 && String.fromCharCode(...head.subarray(0, 5)) === '%PDF-'
}

export function isCertLab(v: unknown): v is CertLab {
  return typeof v === 'string' && (CERT_LABS as readonly string[]).includes(v)
}

/** The lab's full name, or null for a missing or unknown value. */
export function certLabName(lab: string | null | undefined): string | null {
  return isCertLab(lab) ? CERT_LAB_NAMES[lab] : null
}

/** Short badge text: "Certified · GIA", "Certified" when no lab is named or the lab is "other". */
export function certBadge(stone: { has_certificate?: boolean | null; cert_lab?: string | null }): string | null {
  if (stone.has_certificate !== true) return null
  const lab = isCertLab(stone.cert_lab) && stone.cert_lab !== 'OTHER' ? stone.cert_lab : null
  return lab ? `Certified · ${CERT_LAB_NAMES[lab]}` : 'Certified'
}

/** Checks the lab and report number fields of the seller form, given whether a certificate PDF is attached. */
export function parseCertDetails(rawLab: string, rawNumber: string, hasCertificate: boolean):
  { value: { cert_lab: CertLab | null; cert_number: string | null } } | { error: string } {
  const lab = rawLab.trim()
  const number = rawNumber.trim().replace(/\s+/g, ' ')
  if (!hasCertificate) {
    if (lab || number) return { error: 'Upload the certificate PDF to add its lab and report number.' }
    return { value: { cert_lab: null, cert_number: null } }
  }
  if (!isCertLab(lab)) return { error: 'Choose the lab that issued the certificate.' }
  if (!CERT_NUMBER.test(number)) return { error: 'Enter the report number as printed on the certificate (letters, digits, spaces, dots, slashes or dashes, up to 40).' }
  return { value: { cert_lab: lab, cert_number: number } }
}

import { CATEGORIES, CLARITY_GRADES, NATURES } from '@/lib/stones/stones'
import { parseCertDetails, type CertLab } from '@/lib/stones/certificates'

export const MAX_PHOTOS = 6
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024
export const MAX_CERT_BYTES = 10 * 1024 * 1024
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export type NewStone = {
  title: string
  category: (typeof CATEGORIES)[number]
  nature: (typeof NATURES)[number]
  carat: number
  clarity: string | null
  colour: string | null
  cut: string | null
  price_inr: number | null
  photos: string[]
  certificate_path: string | null
  cert_lab: CertLab | null
  cert_number: string | null
}

// The number forms a browser's number field sends; Number() alone also takes hex, binary and "Infinity".
const DECIMAL = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/

function safePath(p: string, uid: string) {
  return p.startsWith(`${uid}/`) && !p.includes('..') && !p.endsWith('/') && p.length <= 300
}

/** Trust-boundary validation of the add-stone form. */
export function parseNewStone(get: (k: string) => FormDataEntryValue | null, getAll: (k: string) => FormDataEntryValue[], uid: string): { value: NewStone } | { error: string } {
  const str = (k: string) => (typeof get(k) === 'string' ? (get(k) as string).trim() : '')
  const title = str('title')
  if (!title || title.length > 200) return { error: 'Enter a title (up to 200 characters).' }
  const category = str('category') as NewStone['category']
  if (!(CATEGORIES as readonly string[]).includes(category)) return { error: 'Choose a category.' }
  const nature = str('nature') as NewStone['nature']
  if (!(NATURES as readonly string[]).includes(nature)) return { error: 'Choose whether the stone is natural, lab-grown or artificial.' }
  const carat = Number(str('carat'))
  if (!DECIMAL.test(str('carat')) || !Number.isFinite(carat) || carat <= 0 || carat > 1000) return { error: 'Carat weight must be above 0 and at most 1000.' }
  let clarity: string | null = null
  if (category !== 'pearl') {
    if (!(CLARITY_GRADES as readonly string[]).includes(str('clarity'))) return { error: 'Choose a clarity grade.' }
    clarity = str('clarity')
  }
  let price: number | null = null
  if (str('price') !== '') {
    price = Number(str('price'))
    if (!DECIMAL.test(str('price')) || !Number.isInteger(price) || price < 1 || price > 1e12) return { error: 'Asking price must be a whole number of rupees, or left blank for price on request.' }
  }
  const colour = str('colour').slice(0, 100) || null
  const cut = str('cut').slice(0, 100) || null
  const photos = [...new Set(getAll('photos').filter((v): v is string => typeof v === 'string' && v !== ''))]
  if (photos.length > MAX_PHOTOS) return { error: `Add at most ${MAX_PHOTOS} photos.` }
  if (!photos.every((p) => safePath(p, uid))) return { error: 'A photo path is not valid. Upload the photos again.' }
  const cert = str('certificate_path') || null
  if (cert && !(safePath(cert, uid) && cert.toLowerCase().endsWith('.pdf'))) return { error: 'The certificate must be an uploaded PDF.' }
  const details = parseCertDetails(str('cert_lab'), str('cert_number'), cert !== null)
  if ('error' in details) return details
  return { value: { title, category, nature, carat, clarity, colour, cut, price_inr: price, photos, certificate_path: cert, ...details.value } }
}

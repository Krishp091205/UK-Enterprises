'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { createStone, updateStone } from '../actions'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { createClient } from '@/lib/supabase/client'
import { CATEGORIES, CLARITY_GRADES, NATURES } from '@/lib/stones/stones'
import { CERT_LABS, CERT_LAB_NAMES, parseCertDetails } from '@/lib/stones/certificates'
import { MAX_CERT_BYTES, MAX_PHOTOS, MAX_PHOTO_BYTES, PHOTO_TYPES, type NewStone } from '@/lib/stones/sellerStone'

const select = 'rounded-sm border border-line bg-vault px-3 py-2.5 text-ivory focus:border-gold'
const catLabel: Record<string, string> = { diamond: 'Diamond', gem: 'Gemstone', pearl: 'Pearl', artificial: 'Artificial' }
const natLabel: Record<string, string> = { natural: 'Natural', lab_grown: 'Lab-grown', artificial: 'Artificial' }
const safeName = (n: string) => n.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80)

/** Add form, or edit form when `stone` is given. On edit, leaving a file input empty keeps the current files. */
export function NewStoneForm({ stone }: { stone?: NewStone & { id: string } }) {
  const router = useRouter()
  const [category, setCategory] = useState<string>(stone?.category ?? 'gem')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function submit(fd: FormData) {
    start(async () => {
      setError(null)
      const photos = fd.getAll('photoFiles').filter((f): f is File => f instanceof File && f.size > 0)
      const cert = fd.get('certFile')
      const certFile = cert instanceof File && cert.size > 0 ? cert : null
      if (photos.length > MAX_PHOTOS) return setError(`Add at most ${MAX_PHOTOS} photos.`)
      if (photos.some((f) => !PHOTO_TYPES.includes(f.type))) return setError('Photos must be JPEG, PNG or WebP images.')
      if (photos.some((f) => f.size > MAX_PHOTO_BYTES)) return setError('Each photo must be 5 MB or smaller.')
      if (certFile && (certFile.type !== 'application/pdf' || certFile.size > MAX_CERT_BYTES)) return setError('The certificate must be a PDF of 10 MB or smaller.')
      // Check the lab and report number before uploading anything, so a missing lab doesn't upload (then delete) every photo.
      const certCheck = parseCertDetails(String(fd.get('cert_lab') ?? ''), String(fd.get('cert_number') ?? ''), certFile !== null || !!stone?.certificate_path)
      if ('error' in certCheck) return setError(certCheck.error)

      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return setError('Your session has expired. Sign in again.')
      const uploaded: { bucket: string; path: string }[] = []
      const send = async (bucket: string, f: File) => {
        const path = `${user.id}/${crypto.randomUUID()}-${safeName(f.name)}`
        const { error: e } = await sb.storage.from(bucket).upload(path, f, { contentType: f.type })
        if (e) throw new Error(`Could not upload ${f.name}.`)
        uploaded.push({ bucket, path })
        return path
      }
      try {
        const out = new FormData()
        for (const k of ['title', 'category', 'nature', 'carat', 'clarity', 'colour', 'cut', 'price', 'cert_lab', 'cert_number']) {
          const v = fd.get(k)
          if (typeof v === 'string') out.set(k, v)
        }
        if (photos.length) for (const f of photos) out.append('photos', await send('stone-photos', f))
        else for (const p of stone?.photos ?? []) out.append('photos', p)
        if (certFile) out.set('certificate_path', await send('certificates', certFile))
        else if (stone?.certificate_path) out.set('certificate_path', stone.certificate_path)
        const r = stone ? await updateStone(stone.id, out) : await createStone(out)
        if ('error' in r) throw new Error(r.error)
        router.push('/seller')
        router.refresh()
      } catch (e) {
        for (const u of uploaded) await sb.storage.from(u.bucket).remove([u.path])
        setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
      }
    })
  }

  return (
    <form action={submit} className="flex flex-col gap-5">
      {error && <p role="alert" className="border-l-2 border-ruby bg-vault px-3 py-2 text-sm text-ruby">{error}</p>}
      <Input id="title" label="Title" required maxLength={200} placeholder="Burmese ruby, oval cut" defaultValue={stone?.title} />
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="category" className="text-sm text-stone">Category</label>
          <select id="category" name="category" value={category} onChange={(e) => setCategory(e.target.value)} className={select}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{catLabel[c]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="nature" className="text-sm text-stone">Type</label>
          <select id="nature" name="nature" defaultValue={stone?.nature ?? 'natural'} className={select}>
            {NATURES.map((n) => <option key={n} value={n}>{natLabel[n]}</option>)}
          </select>
        </div>
        <Input id="carat" label="Carat weight" type="number" step="0.01" min="0.01" max="1000" required defaultValue={stone?.carat} />
        {category !== 'pearl' && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="clarity" className="text-sm text-stone">Clarity</label>
            <select id="clarity" name="clarity" required defaultValue={stone?.clarity ?? ''} className={select}>
              <option value="" disabled>Choose a grade</option>
              {CLARITY_GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
        )}
        <Input id="colour" label="Colour" maxLength={100} defaultValue={stone?.colour ?? undefined} />
        <Input id="cut" label="Cut" maxLength={100} defaultValue={stone?.cut ?? undefined} />
      </div>
      <Input id="price" label="Asking price in ₹ (leave blank for price on request)" type="number" min="1" max="1000000000000" step="1" inputMode="numeric" defaultValue={stone?.price_inr ?? undefined} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="photoFiles" className="text-sm text-stone">Photos (up to {MAX_PHOTOS}, JPEG, PNG or WebP, 5 MB each){stone && `. Leave empty to keep the current ${stone.photos.length}; new photos replace them all.`}</label>
        <input id="photoFiles" name="photoFiles" type="file" multiple accept="image/jpeg,image/png,image/webp" className="text-sm text-stone file:mr-4 file:rounded-sm file:border file:border-line file:bg-vault file:px-3 file:py-2 file:text-ivory" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="certFile" className="text-sm text-stone">Certificate (PDF, 10 MB). Approved buyers can view it through a short-lived link; it is never public.{stone?.certificate_path && ' Leave empty to keep the current one.'}</label>
        <input id="certFile" name="certFile" type="file" accept="application/pdf" className="text-sm text-stone file:mr-4 file:rounded-sm file:border file:border-line file:bg-vault file:px-3 file:py-2 file:text-ivory" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cert_lab" className="text-sm text-stone">Certificate lab (needed with a certificate)</label>
          <select id="cert_lab" name="cert_lab" defaultValue={stone?.cert_lab ?? ''} className={select}>
            <option value="">No certificate</option>
            {CERT_LABS.map((l) => <option key={l} value={l}>{CERT_LAB_NAMES[l]}</option>)}
          </select>
        </div>
        <Input id="cert_number" label="Report number on the certificate" maxLength={40} defaultValue={stone?.cert_number ?? undefined} />
      </div>
      <p className="-mt-2 text-xs text-stone">The factory check compares the lab and report number with the PDF. Stones that pass show a Certified badge; the PDF and the number are shown only to approved accounts.</p>
      <Button type="submit" disabled={pending} className="mt-2 self-start">{pending ? 'Uploading and saving…' : stone ? 'Save changes' : 'Submit for factory check'}</Button>
    </form>
  )
}

import { ApplyForm } from './ApplyForm'

export const metadata = { title: 'Apply as a collector' }

export default function ApplyPage() {
  return (
    <section className="mx-auto w-full max-w-xl px-6 py-16">
      <p className="text-sm uppercase tracking-[0.3em] text-gold">By application only</p>
      <h1 className="mt-3 font-display text-5xl font-semibold">Collector Reserve</h1>
      <p className="mt-4 text-stone">
        An invitation-only tier of rare, certified stones, offered privately to established collectors and trade
        buyers. Tell us a little about yourself; there is no password to set until you are approved.
      </p>
      <div className="mt-10"><ApplyForm /></div>
    </section>
  )
}

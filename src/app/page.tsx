import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

const checks = [
  { name: "Clarity", body: "Graded under magnification and compared with the certificate, so the grade you read is the grade in the stone." },
  { name: "Authenticity", body: "Natural, lab-grown or artificial is established and stated plainly on every listing." },
  { name: "Carat", body: "Weighed on our own scales. The carat on the page is the carat you receive." },
];

const steps = [
  { title: "Apply or browse", body: "Anyone can browse the open catalogue. Collectors apply once and are invited after approval." },
  { title: "Enquire or reserve", body: "Ask a question, or reserve a stone so nobody else can. We reply and arrange the deal." },
  { title: "Verified purchase", body: "Pay through UK Enterprises. The stone ships only after it has passed the factory check." },
];

function Gem() {
  return (
    <svg viewBox="0 0 320 280" role="img" aria-label="A faceted diamond drawn in gold lines" className="w-full max-w-md">
      <defs>
        <radialGradient id="glow" cx="50%" cy="38%" r="60%">
          <stop offset="0%" stopColor="#e4c274" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#e4c274" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="160" cy="120" rx="150" ry="120" fill="url(#glow)" />
      <g fill="none" stroke="#c9a24b" strokeWidth="1.2" strokeLinejoin="round">
        <path d="M80 30h160l60 70-140 160L20 100 80 30Z" />
        <path d="M20 100h280" />
        <path d="M80 30l40 70 40-70 40 70 40-70" />
        <path d="M120 100l40 160 40-160" />
        <path d="M20 100l100 0M200 100h100" />
        <path d="M120 100 80 30M200 100l40-70" strokeOpacity="0.5" />
      </g>
      <path d="M120 100h80l-40 160Z" fill="#e4c274" fillOpacity="0.1" />
      <path d="M80 30l40 70 40-70Z" fill="#f2ecdd" fillOpacity="0.08" />
    </svg>
  );
}

export default function Home() {
  return (
    <>
      <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-[1.2fr_1fr] lg:py-28">
        <div>
          <h1 className="font-display text-5xl font-semibold leading-[1.05] sm:text-6xl lg:text-7xl">
            Diamonds and gems, checked at the factory before you ever see them.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-stone">
            A private marketplace for collectors and generational jewellers. Every stone is verified for clarity, authenticity and carat before it is listed.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/catalogue" className={buttonClass()}>Browse catalogue</Link>
            <Link href="/apply" className={buttonClass("outline")}>Apply as collector</Link>
            <Link href="/signup" className={buttonClass("outline")}>Sell with us</Link>
          </div>
        </div>
        <div className="flex justify-center lg:justify-end" aria-hidden={false}>
          <Gem />
        </div>
      </section>

      <section className="border-y border-line bg-vault">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="font-display text-4xl font-semibold">The factory verified promise</h2>
          <p className="mt-3 max-w-2xl text-stone">
            No stone reaches the catalogue on a seller&apos;s word alone. Each one is inspected at our factory first, and we reject what does not match its description.
          </p>
          <dl className="mt-10 grid gap-px bg-line sm:grid-cols-3">
            {checks.map((c) => (
              <div key={c.name} className="bg-vault p-6 sm:pr-8">
                <dt className="font-display text-2xl text-gold-bright">{c.name}</dt>
                <dd className="mt-3 leading-relaxed text-stone">{c.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 py-20">
        <h2 className="font-display text-4xl font-semibold">How it works</h2>
        <ol className="mt-10 grid gap-10 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="border-t border-gold pt-5">
              <p className="font-display text-3xl text-gold">{i + 1}</p>
              <h3 className="mt-2 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-stone">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-24">
        <div className="grid gap-8 border border-gold/60 bg-vault p-8 sm:p-12 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 className="font-display text-4xl font-semibold">Collector Reserve</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-stone">
              The rarest stones are never listed publicly. They are shown only to approved collectors, by invitation. Apply and, once approved, you will receive an invite to set up your account.
            </p>
          </div>
          <Link href="/apply" className={buttonClass()}>Apply as collector</Link>
        </div>
      </section>
    </>
  );
}

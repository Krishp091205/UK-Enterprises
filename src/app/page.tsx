import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { BuildChart, TOTAL_CHANGES } from "@/components/home/BuildChart";
import { HeroScene } from "@/components/home/HeroScene";
import { StoneWalkthrough } from "@/components/home/StoneWalkthrough";
import { RESERVATION_HOURS } from "@/lib/reservations";

const features = [
  { id: "checks", label: "The factory check", lead: "We check the stone.", rest: "Then you see it.",
    body: "Clarity is graded under magnification and compared with the certificate. Natural, lab-grown or artificial is stated plainly. Carat is weighed on our own scales. If a stone does not match its description, we turn it away." },
  { id: "reserve", label: "Enquire or reserve", lead: "Ask a question.", rest: "Or hold it for a day.",
    body: `Send an enquiry and we reply on your account page. Reserve a stone and nobody else can take it for ${RESERVATION_HOURS} hours while we arrange the deal with you.` },
  { id: "reserve-tier", label: "Collector Reserve", lead: "Some stones stay private.", rest: "Collectors get invited.",
    body: "Apply once and tell us about yourself. If you are approved, we email you an invite to set up your account, and the Reserve appears in your catalogue." },
];

const ways = [
  { name: "Open buyer", big: "Free to join", unit: "Sign up with an email", points: ["Browse the open catalogue", `Enquire, or reserve for ${RESERVATION_HOURS} hours`, "Track orders on your account page"], href: "/signup", action: "Create an account" },
  { name: "Collector", big: "By application", unit: "We review every one", points: ["Everything an open buyer gets", "The Collector Reserve", "For collectors and generational jewellers"], href: "/apply", action: "Apply as collector", best: true },
  { name: "Seller", big: "After approval", unit: "Sign up as a seller", points: ["List stones with photos and certificate", "Follow each check and sale", "Your name is never shown to buyers"], href: "/signup", action: "Sell with us" },
  { name: "Private supplier", big: "By invitation", unit: "Set up by UK Enterprises", points: ["Stones sold as the UK Enterprises Collection", "The same factory check", "Account created for you"] },
];

const faqs = [
  ["What does factory verified mean?", "Our factory has inspected the stone for clarity, authenticity and carat, and an admin has approved the listing. Stones that have not passed do not appear in the catalogue."],
  ["Do I need an account to look around?", "No. Anyone can browse the open catalogue. You need an account to enquire, reserve or see certificates."],
  ["How long does a reservation last?", `${RESERVATION_HOURS} hours. Your account page shows when it ends. After that, the stone goes back on sale unless we have turned it into an order.`],
  ["Who do I pay?", "UK Enterprises, directly. When your payment arrives, we mark the order as paid and it shows on your account page."],
  ["Will I know who the seller is?", "No, and the seller will not know who you are. Each stone is labelled either Verified seller or UK Enterprises Collection, and all contact goes through us."],
  ["Do you sell lab-grown and artificial stones?", "Yes. Each listing says whether the stone is natural, lab-grown or artificial, and you can filter the catalogue by it."],
];

const finder = [
  { title: "By type", links: [["Diamonds", "category=diamond"], ["Gems", "category=gem"], ["Pearls", "category=pearl"], ["Artificial stones", "category=artificial"]] },
  { title: "By nature and size", links: [["Natural", "nature=natural"], ["Lab-grown", "nature=lab_grown"], ["Under 1 carat", "maxCarat=0.99"], ["2 carats and over", "minCarat=2"]] },
  { title: "By price", links: [["Under ₹50,000", "maxPrice=50000"], ["₹50,000 to ₹2,00,000", "minPrice=50000&maxPrice=200000"], ["Over ₹2,00,000", "minPrice=200000"], ["Lowest price first", "sort=price_asc"]] },
];

const wrap = "mx-auto w-full max-w-6xl px-5 sm:px-6";
const h2 = "text-4xl font-semibold leading-[1.08] sm:text-5xl";

export default function Home() {
  return (
    <>
      <section className={`${wrap} grid items-center gap-x-10 gap-y-14 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.32fr)] lg:py-20`}>
        <div>
          <h1 className="text-[2.6rem] font-semibold leading-[1.06] sm:text-6xl lg:text-[2.3rem] xl:text-[2.75rem]">
            Every stone checked. <span className="block text-stone">Every step shown.</span>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-stone">
            Diamonds, gems, pearls and artificial stones for <strong className="font-semibold text-ivory">collectors</strong> and{" "}
            <strong className="font-semibold text-ivory">generational jewellers</strong>. Agents build the marketplace. Our factory checks what goes in it.
          </p>
          <Link href="/catalogue" className="mt-9 inline-flex items-center gap-10 rounded-md bg-gold px-5 py-3.5 text-ink transition-colors hover:bg-gold-bright">
            <span><span className="block font-semibold">Browse the catalogue</span><span className="block text-[13px] text-ink/80">No account needed</span></span>
            <svg viewBox="0 0 16 16" className="w-4" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="M2 8h12M9 3l5 5-5 5" /></svg>
          </Link>
          <p className="mt-5 text-sm text-stone">New here? <Link href="/#how" className="font-medium text-ivory underline decoration-line underline-offset-4 hover:text-gold-bright">See how it works</Link></p>
        </div>
        <HeroScene />
      </section>

      <section id="how" className={`${wrap} py-20 lg:py-32`}>
        <ol className="space-y-28 lg:space-y-44">
          {features.map((f, i) => (
            <li key={f.id} id={f.id} className="grid gap-x-10 gap-y-6 lg:grid-cols-[16rem_1fr]">
              <div className="lg:pt-4">
                <span aria-hidden className="flex h-1 w-28 gap-1">{features.map((_, k) => <span key={k} className={`flex-1 rounded-full ${k <= i ? "bg-gold" : "bg-line"}`} />)}</span>
                <p className="mt-4 label-mono"><span className="text-gold-bright">{i + 1}</span> {f.label}</p>
              </div>
              <div>
                <h2 className="text-4xl font-semibold leading-[1.08] sm:text-6xl">{f.lead} <span className="block text-stone">{f.rest}</span></h2>
                <p className="mt-6 max-w-xl text-lg leading-relaxed text-stone">{f.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-16 lg:pl-[18.5rem]"><Link href="/#stone-page" className="text-sm font-medium text-gold hover:text-gold-bright">See what a stone page shows you</Link></p>
      </section>

      <section id="build" className={`${wrap} pt-24 lg:pt-44`}>
        <div className="mx-auto max-w-3xl text-center">
          <h2 className={h2}><span className="text-gold-bright">{TOTAL_CHANGES}</span> changes in three days. <span className="block text-stone">This is how the site got made.</span></h2>
          <p className="mx-auto mt-6 max-w-lg leading-relaxed text-stone">Agents worked through six areas of the site. The chart is drawn from the project&apos;s own record, up to 16 December 2026.</p>
        </div>
        <div className="mt-14"><BuildChart /></div>
      </section>

      <section id="stone-page" className={`${wrap} pt-28 lg:pt-44`}>
        <div className="mx-auto max-w-2xl text-center">
          <h2 className={h2}>Everything on one page. <span className="block text-stone">Before you ask.</span></h2>
          <p className="mx-auto mt-6 max-w-lg leading-relaxed text-stone">Each stone has the same facts in the same places, so you can compare two in a minute.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/catalogue" className={buttonClass()}>Browse catalogue</Link>
            <Link href="/apply" className={buttonClass("outline")}>Apply as collector</Link>
          </div>
        </div>
        <div className="mt-16"><StoneWalkthrough /></div>
      </section>

      <section id="ways-in" className={`${wrap} pt-28 lg:pt-44`}>
        <h2 className={h2}>Ways in</h2>
        <div className="mt-10 overflow-hidden rounded-md border border-line">
          <ol className="grid gap-px border-b border-line bg-line text-sm sm:grid-cols-4">
            {["Join or apply", "Enquire or reserve", "Pay UK Enterprises", "Stone is sent to you"].map((s, i) => (
              <li key={s} className="flex items-center gap-3 bg-vault px-5 py-3 sm:py-4"><span className="font-mono text-xs text-gold-bright">{i + 1}</span>{s}</li>
            ))}
          </ol>
          <ul className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
            {ways.map((w) => (
              <li key={w.name} className={`flex flex-col p-6 ${w.best ? "bg-vault-2 shadow-[inset_0_2px_0_var(--color-gold)]" : "bg-ink"}`}>
                <h3 className={`font-mono text-xs tracking-normal ${w.best ? "text-gold-bright" : "text-stone"}`}>{w.name}</h3>
                <p className="mt-5 text-[1.65rem] font-semibold leading-tight tracking-tight">{w.big}</p>
                <p className="mt-1 text-sm text-stone">{w.unit}</p>
                <ul className="mt-6 mb-8 space-y-2.5 text-sm leading-snug">
                  {w.points.map((p) => (
                    <li key={p} className="flex gap-2.5"><svg viewBox="0 0 12 10" className="mt-1.5 h-2 w-2.5 shrink-0 text-gold" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m1 5 3.500 3.500L11 1" /></svg>{p}</li>
                  ))}
                </ul>
                {w.href ? <Link href={w.href} className={`${buttonClass(w.best ? "gold" : "outline")} mt-auto`}>{w.action}</Link>
                  : <p className="mt-auto py-2.5 text-sm text-stone">Arranged with us directly</p>}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-6 grid gap-x-10 gap-y-3 text-sm leading-relaxed text-stone sm:grid-cols-3">
          <p>Prices are in Indian rupees. Some stones say &quot;Price on request&quot;; send an enquiry to get one.</p>
          <p>A reservation is a hold, not a payment. It ends by itself after {RESERVATION_HOURS} hours.</p>
          <details><summary className="font-medium text-ivory hover:text-gold-bright">How payment works <span aria-hidden className="text-stone">+</span></summary><p className="mt-2">You pay UK Enterprises, not the seller. An admin confirms the payment, and your order changes to paid.</p></details>
        </div>
      </section>

      <section id="faq" className={`${wrap} grid gap-10 pt-28 lg:grid-cols-[1fr_1.7fr] lg:pt-44`}>
        <h2 className={h2}>Questions, <span className="block text-stone">answered.</span></h2>
        <div className="space-y-2">
          {faqs.map(([q, a], i) => (
            <details key={q} name="faq" open={i === 0} className="group rounded-md border border-line transition-colors open:bg-vault hover:border-stone/50">
              <summary className="flex items-center justify-between gap-6 px-5 py-4 font-medium">
                {q}
                <svg viewBox="0 0 12 12" className="w-3 shrink-0 text-stone group-open:text-gold" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M0 6h12" /><path d="M6 0v12" className="group-open:hidden" /></svg>
              </summary>
              <p className="max-w-xl px-5 pb-5 leading-relaxed text-stone">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={`${wrap} py-28 lg:py-44`}>
        <h2 className={h2}>Find your stone</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {finder.map((c) => (
            <div key={c.title} className="rounded-md border border-line bg-vault p-6">
              <h3 className="font-mono text-xs tracking-normal text-stone">{c.title}</h3>
              <ul className="mt-3">
                {c.links.map(([text, qs]) => (
                  <li key={qs} className="border-t border-line first:border-0"><Link href={`/catalogue?${qs}`} className="block py-3 font-medium transition-colors hover:text-gold-bright">{text}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

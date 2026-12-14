import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

// Placeholder: the real landing page is built in Task 9.
export default function Home() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-6 py-24">
      <h1 className="font-display text-5xl font-semibold leading-tight sm:text-6xl">
        Gemstones, checked at the factory before they reach you.
      </h1>
      <p className="max-w-xl text-lg leading-relaxed text-stone">
        A private marketplace for buyers, collectors and sellers of certified stones.
      </p>
      <div className="flex gap-3 pt-2">
        <Link href="/catalogue" className={buttonClass()}>Browse the catalogue</Link>
        <Link href="/signup" className={buttonClass("outline")}>Create an account</Link>
      </div>
    </section>
  );
}

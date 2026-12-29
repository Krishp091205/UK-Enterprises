export function AuthCard({ title, error, notice, children }: { title: string; error?: string; notice?: string; children: React.ReactNode }) {
  return (
    <section className="mx-auto w-full max-w-md px-6 py-16">
      <h1 className="font-display text-4xl font-semibold">{title}</h1>
      {error && <p role="alert" className="mt-5 border-l-2 border-ruby bg-vault px-3 py-2 text-sm text-ruby">{error}</p>}
      {notice && <p className="mt-5 border-l-2 border-emerald bg-vault px-3 py-2 text-sm text-emerald">{notice}</p>}
      <div className="mt-6">{children}</div>
    </section>
  )
}

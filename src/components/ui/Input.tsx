import type { InputHTMLAttributes } from 'react'

export function Input({ label, id, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-stone">{label}</label>
      <input
        id={id}
        name={id}
        {...props}
        className="rounded-sm border border-line bg-vault px-3 py-2.5 text-ivory placeholder:text-stone/50 focus:border-gold"
      />
    </div>
  )
}

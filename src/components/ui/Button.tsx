import type { ButtonHTMLAttributes } from 'react'

type Variant = 'gold' | 'outline'

const styles: Record<Variant, string> = {
  gold: 'bg-gold text-ink hover:bg-gold-bright',
  outline: 'border border-line text-ivory hover:border-gold hover:text-gold-bright',
}

export function buttonClass(variant: Variant = 'gold') {
  return `inline-flex items-center justify-center rounded-sm px-5 py-2.5 text-sm font-semibold tracking-wide transition-colors ${styles[variant]}`
}

export function Button({
  variant = 'gold',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...props} className={`${buttonClass(variant)} ${className}`} />
}

import { SetPasswordForm } from './SetPasswordForm'

export const metadata = { title: 'Set your password' }

export default function SetPasswordPage() {
  return (
    <section className="mx-auto w-full max-w-md px-6 py-16">
      <h1 className="font-display text-4xl font-semibold">Welcome to Collector Reserve</h1>
      <p className="mt-3 text-stone">Choose a password to finish setting up your account.</p>
      <SetPasswordForm />
    </section>
  )
}

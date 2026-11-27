import { AuthForm } from '@/components/auth/auth-form'
import { loginAction } from '@/app/actions/auth'

export const metadata = { title: 'Sign in | MarketPlace' }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const safeNext = next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/account'
  return <AuthForm kind="login" action={loginAction} next={safeNext} />
}

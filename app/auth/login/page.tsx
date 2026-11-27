import { AuthForm } from '@/components/auth/auth-form'
import { loginAction } from '@/app/actions/auth'

export const metadata = { title: 'Sign in | MarketPlace' }

export default function LoginPage() {
  return <AuthForm kind="login" action={loginAction} />
}

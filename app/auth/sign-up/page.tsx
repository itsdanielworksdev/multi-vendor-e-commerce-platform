import { AuthForm } from '@/components/auth/auth-form'
import { signUpAction } from '@/app/actions/auth'

export const metadata = { title: 'Create account | MarketPlace' }

export default function SignUpPage() {
  return <AuthForm kind="sign-up" action={signUpAction} />
}

import { AuthForm } from '@/components/auth/auth-form'
import { requestPasswordResetAction } from '@/app/actions/auth'

export const metadata = { title: 'Password recovery | MarketPlace' }

export default function ForgotPasswordPage() {
  return <AuthForm kind="forgot-password" action={requestPasswordResetAction} />
}

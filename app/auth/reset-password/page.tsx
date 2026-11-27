import { AuthForm } from '@/components/auth/auth-form'
import { updatePasswordAction } from '@/app/actions/auth'

export const metadata = { title: 'Update password | MarketPlace' }

export default function ResetPasswordPage() {
  return <AuthForm kind="reset-password" action={updatePasswordAction} />
}

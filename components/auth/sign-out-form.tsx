'use client'

import { signOutAction } from '@/app/actions/auth'

export function SignOutForm() {
  return <form action={signOutAction}><button type="submit" className="button button--light">Sign out</button></form>
}

'use server'

import { createClient } from '@/lib/supabase/server'
import { checkAuthRateLimit } from '@/lib/auth-rate-limit'
import { z } from 'zod'
import { redirect } from 'next/navigation'
import type { AuthActionState } from '@/components/auth/auth-form'

const emailSchema = z.string().trim().email().max(254)
const passwordSchema = z.string().min(8).max(128)

function text(formData: FormData, key: string) {
  const value = formData.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function authCallbackUrl() {
  if (process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL) {
    return process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL
  }
  const host = process.env.VERCEL_URL
  return host ? `https://${host}/auth/callback` : 'http://localhost:3000/auth/callback'
}

function recoveryCallbackUrl() {
  const callback = new URL(authCallbackUrl())
  callback.searchParams.set('next', '/auth/reset-password')
  return callback.toString()
}

function isRateLimit(error: { status?: number; code?: string }) {
  return error.status === 429 || error.code?.includes('rate_limit') === true
}

export async function loginAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({ email: emailSchema, password: z.string().min(1).max(128) }).safeParse({
    email: text(formData, 'email').toLowerCase(),
    password: formData.get('password'),
  })
  if (!parsed.success) return { kind: 'error', message: 'Enter a valid email and password.' }
  const rateLimit = await checkAuthRateLimit('login', parsed.data.email)
  if (rateLimit === 'limited') return { kind: 'error', message: 'Too many sign-in attempts. Please wait and try again.' }
  if (rateLimit === 'unavailable') return { kind: 'error', message: 'Secure sign-in is temporarily unavailable. Please try again shortly.' }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) {
    if (error.code === 'email_not_confirmed') {
      return { kind: 'error', message: 'Please confirm your email address using the link we sent you.' }
    }
    if (isRateLimit(error)) return { kind: 'error', message: 'Too many attempts. Please wait a little and try again.' }
    if (error.code === 'invalid_credentials') return { kind: 'error', message: 'Invalid email or password.' }
    console.error('[auth] Sign-in failed:', error.code ?? error.status ?? 'unknown')
    return { kind: 'error', message: 'We could not sign you in right now. Please try again.' }
  }
  const candidate = text(formData, 'next')
  const next = candidate.startsWith('/') && !candidate.startsWith('//') && !candidate.includes('\\') ? candidate : '/account'
  redirect(next)
}

export async function signUpAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({
    displayName: z.string().trim().min(1).max(120),
    email: emailSchema,
    password: passwordSchema,
    confirmation: z.string().min(1),
  }).safeParse({
    displayName: text(formData, 'display_name'),
    email: text(formData, 'email').toLowerCase(),
    password: formData.get('password'),
    confirmation: formData.get('password_confirmation'),
  })
  if (!parsed.success) return { kind: 'error', message: 'Check your name, email, and password. Passwords must be at least 8 characters.' }
  if (parsed.data.password !== parsed.data.confirmation) return { kind: 'error', message: 'Your passwords do not match.' }
  const rateLimit = await checkAuthRateLimit('signUp', parsed.data.email)
  if (rateLimit === 'limited') return { kind: 'error', message: 'Too many sign-up attempts. Please wait and try again.' }
  if (rateLimit === 'unavailable') return { kind: 'error', message: 'Secure sign-up is temporarily unavailable. Please try again shortly.' }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: authCallbackUrl(),
      data: { display_name: parsed.data.displayName },
    },
  })

  if (error) {
    if (error.code === 'weak_password') return { kind: 'error', message: 'Please choose a stronger password.' }
    if (error.code === 'email_address_invalid') return { kind: 'error', message: 'Please use a valid email address.' }
    if (error.code === 'email_address_not_authorized') return { kind: 'error', message: 'Confirmation email cannot be sent to that address. Use an address permitted by the configured mail provider.' }
    if (isRateLimit(error)) return { kind: 'error', message: 'Too many sign-up attempts. Please wait and try again.' }
    console.error('[auth] Sign-up failed:', error.code ?? error.status ?? 'unknown')
    return { kind: 'error', message: 'We could not create your account right now. Please try again.' }
  }

  if (data.session) redirect('/account')
  redirect('/auth/sign-up-success')
}

export async function requestPasswordResetAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = emailSchema.safeParse(text(formData, 'email').toLowerCase())
  if (!parsed.success) return { kind: 'error', message: 'Enter a valid email address.' }
  const rateLimit = await checkAuthRateLimit('recovery', parsed.data)
  if (rateLimit === 'limited') return { kind: 'error', message: 'Too many reset requests. Please wait and try again.' }
  if (rateLimit === 'unavailable') return { kind: 'error', message: 'Secure password recovery is temporarily unavailable. Please try again shortly.' }

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: recoveryCallbackUrl(),
  })
  if (error) {
    if (isRateLimit(error)) return { kind: 'error', message: 'Too many requests. Please wait a little and try again.' }
    console.error('[auth] Password recovery failed:', error.code ?? error.status ?? 'unknown')
  }
  return { kind: 'success', message: 'If an account matches that address, password reset instructions will arrive shortly.' }
}

export async function updatePasswordAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({ password: passwordSchema, confirmation: z.string().min(1) }).safeParse({
    password: formData.get('password'),
    confirmation: formData.get('password_confirmation'),
  })
  if (!parsed.success) return { kind: 'error', message: 'Choose a password of at least 8 characters.' }
  if (parsed.data.password !== parsed.data.confirmation) return { kind: 'error', message: 'Your passwords do not match.' }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { kind: 'error', message: 'Your reset session has expired. Request a new password reset link.' }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) {
    if (error.code === 'weak_password') return { kind: 'error', message: 'Please choose a stronger password.' }
    if (isRateLimit(error)) return { kind: 'error', message: 'Too many attempts. Please wait a little and try again.' }
    console.error('[auth] Password update failed:', error.code ?? error.status ?? 'unknown')
    return { kind: 'error', message: 'We could not update your password right now. Please try again.' }
  }
  redirect('/account?password=updated')
}

export async function signOutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/')
}

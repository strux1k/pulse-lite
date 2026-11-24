import { NextResponse } from 'next/server'
import { COOKIE, SESSION_DAYS, authEnabled, makeSession, safeEqual } from '@/lib/auth'

export async function POST(req: Request) {
  const form = await req.formData()
  const user = String(form.get('username') ?? '')
  const pass = String(form.get('password') ?? '')
  const next = String(form.get('next') ?? '')
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/'

  const ok = authEnabled() && safeEqual(user, process.env.AUTH_USERNAME ?? 'admin') && safeEqual(pass, process.env.AUTH_PASSWORD ?? '')
  if (!ok) return NextResponse.redirect(new URL('/login?error=1', req.url), 303)

  const res = NextResponse.redirect(new URL(safeNext, req.url), 303)
  res.cookies.set(COOKIE, await makeSession(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  })
  return res
}

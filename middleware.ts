import { NextResponse, type NextRequest } from 'next/server'
import { COOKIE, authEnabled, verifySession } from './lib/auth'

/** Пускает дальше только со cookie входа. Если AUTH_PASSWORD не задан, вход открыт. */
export async function middleware(req: NextRequest) {
  if (!authEnabled()) return NextResponse.next()
  const { pathname, search } = req.nextUrl
  if (pathname === '/login' || pathname === '/api/login') return NextResponse.next()
  if (await verifySession(req.cookies.get(COOKIE)?.value)) return NextResponse.next()
  const url = req.nextUrl.clone()
  url.pathname = '/login'
  url.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`
  return NextResponse.redirect(url)
}

export const config = { matcher: ['/((?!_next/|favicon.ico).*)'] }

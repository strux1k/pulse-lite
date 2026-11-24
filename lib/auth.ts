/** Вход по одному логину и паролю. Cookie подписана HMAC (Web Crypto работает и в middleware, и в маршрутах). */

export const COOKIE = 'pl_session'
export const SESSION_DAYS = 30

export const authEnabled = () => !!process.env.AUTH_PASSWORD
const secret = () => process.env.AUTH_SECRET || process.env.AUTH_PASSWORD || ''

async function sign(payload: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload))
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('')
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

export async function makeSession(): Promise<string> {
  const exp = String(Date.now() + SESSION_DAYS * 86400000)
  return `${exp}.${await sign(exp)}`
}

export async function verifySession(value: string | undefined): Promise<boolean> {
  if (!value) return false
  const [exp, sig] = value.split('.')
  if (!exp || !sig || Number(exp) < Date.now()) return false
  return safeEqual(sig, await sign(exp))
}

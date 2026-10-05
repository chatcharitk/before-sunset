// Shared staff password → signed, HttpOnly session cookie.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError, cookie } from './http.js';

const COOKIE = 'ess_staff';
const MAX_AGE = 14 * 24 * 3600; // seconds

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new HttpError(500, 'SESSION_SECRET must be set (32+ characters)');
  return s;
}

const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url');
const sameBytes = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

export function checkPassword(pw: string) {
  const expected = process.env.STAFF_PASSWORD;
  if (!expected) throw new HttpError(500, 'STAFF_PASSWORD is not set');
  const h = (s: string) => createHash('sha256').update(s).digest();
  return sameBytes(h(pw), h(expected));
}

export function isStaff(req: Request) {
  const v = cookie(req, COOKIE);
  if (!v) return false;
  const [exp, mac] = v.split('.');
  if (!exp || !mac || !sameBytes(Buffer.from(mac), Buffer.from(sign(exp)))) return false;
  return Number(exp) > Date.now() / 1000;
}

export function requireStaff(req: Request) {
  if (!isStaff(req)) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
}

const secure = (req: Request) => (new URL(req.url).protocol === 'https:' ? '; Secure' : '');

export function sessionCookie(req: Request) {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  return `${COOKIE}=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure(req)}`;
}

export const clearCookie = (req: Request) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure(req)}`;

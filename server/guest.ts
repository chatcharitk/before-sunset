// Guest accounts for the booking page: LINE Login (main channel) or email + password.
// The session is a signed, HttpOnly cookie holding the guest id; passwords are hashed with scrypt.
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import { HttpError, body, clientIp, cookie, json } from './http.js';
import { db, rateLimit } from './db.js';
import { sendMail } from './mail.js';
import { VENUE } from '../shared/venue.js';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const COOKIE = 'bs_guest', STATE = 'bs_line', MAX_AGE = 90 * 24 * 3600;

export interface Guest { id: string; email: string | null; lineId: string | null; name: string; picture: string | null; first: string; last: string; cc: string; phone: string }
const COLS = `id, email, line_id as "lineId", name, picture, first, last, cc, phone`;

// ---------- session cookie ----------
function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new HttpError(500, 'SESSION_SECRET must be set (32+ characters)');
  return s;
}
/** "guest:" keeps these signatures apart from the staff cookie's. */
const sign = (v: string) => createHmac('sha256', secret()).update('guest:' + v).digest('base64url');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const secure = (req: Request) => (new URL(req.url).protocol === 'https:' ? '; Secure' : '');
const sessionCookie = (req: Request, id: string) => {
  const v = `${id}.${Math.floor(Date.now() / 1000) + MAX_AGE}`;
  return `${COOKIE}=${v}.${sign(v)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure(req)}`;
};
const clear = (req: Request, name: string) => `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure(req)}`;

function guestId(req: Request): string | null {
  const v = cookie(req, COOKIE);
  if (!v) return null;
  const [id, exp, mac] = v.split('.');
  if (!id || !exp || !mac || !same(mac, sign(`${id}.${exp}`)) || Number(exp) < Date.now() / 1000) return null;
  return id;
}
export async function currentGuest(req: Request): Promise<Guest | null> {
  const id = guestId(req);
  if (!id) return null;
  const [g] = await db.query<Guest>(`select ${COLS} from guests where id = $1`, [id]);
  return g ?? null;
}
export async function requireGuest(req: Request): Promise<Guest> {
  const g = await currentGuest(req);
  if (!g) throw new HttpError(401, 'กรุณาเข้าสู่ระบบก่อนจอง', 'login');
  return g;
}
/** What the page may know about the signed-in guest. */
const pub = (g: Guest) => ({ name: g.name || g.first, email: g.email, via: g.lineId ? 'line' : 'email', picture: g.picture, first: g.first, last: g.last, cc: g.cc, phone: g.phone });

// ---------- passwords ----------
async function hashPw(pw: string) {
  const salt = randomBytes(16);
  return `s1$${salt.toString('base64url')}$${(await scrypt(pw, salt, 64)).toString('base64url')}`;
}
async function checkPw(pw: string, stored: string | null) {
  // Hash something even when there is no account, so timing doesn't reveal which emails exist.
  const [, salt, hash] = (stored || 's1$AAAAAAAAAAAAAAAAAAAAAA$').split('$');
  const got = (await scrypt(pw, Buffer.from(salt, 'base64url'), 64)).toString('base64url');
  return !!stored && same(got, hash);
}
const newId = () => 'g_' + randomBytes(12).toString('base64url');
const tokenHash = (t: string) => createHash('sha256').update(t).digest('base64url');

// ---------- LINE ----------
const lineConfigured = () => !!(process.env.LINE_CHANNEL_ID && process.env.LINE_CHANNEL_SECRET);
/** Test sign-in without LINE, for local development only (never on Vercel). */
const lineMock = () => process.env.LINE_MOCK === 'on' && !process.env.VERCEL;
const callbackUrl = (req: Request) => `${new URL(req.url).origin}/api/public/line/callback`;
const LANG = /^(th|en|zh)$/;

async function lineProfile(req: Request, code: string, nonce: string) {
  const id = process.env.LINE_CHANNEL_ID!, sec = process.env.LINE_CHANNEL_SECRET!;
  const tok = await fetch('https://api.line.me/oauth2/v2.1/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: callbackUrl(req), client_id: id, client_secret: sec }),
  });
  if (!tok.ok) throw new Error('LINE token ' + tok.status);
  const { id_token } = await tok.json() as { id_token?: string };
  if (!id_token) throw new Error('LINE: no id_token');
  // LINE checks the signature, audience, expiry and nonce for us.
  const ver = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ id_token, client_id: id, nonce }),
  });
  if (!ver.ok) throw new Error('LINE verify ' + ver.status);
  const p = await ver.json() as { sub: string; name?: string; picture?: string; email?: string };
  return { sub: p.sub, name: p.name || '', picture: p.picture || null, email: p.email?.toLowerCase() || null };
}

async function upsertLine(p: { sub: string; name: string; picture: string | null; email: string | null }) {
  const [g] = await db.query<{ id: string }>(
    `insert into guests (id, line_id, name, picture) values ($1, $2, $3, $4)
     on conflict (line_id) do update set name = excluded.name, picture = excluded.picture, last_login = now()
     returning id`, [newId(), p.sub, p.name, p.picture]);
  return g.id;
}

const redirect = (to: string, cookies: string[]) => {
  const h = new Headers({ location: to, 'cache-control': 'no-store' });
  cookies.forEach(c => h.append('set-cookie', c));
  return new Response(null, { status: 302, headers: h });
};

// ---------- routes ----------
const emailField = z.string().trim().toLowerCase().email().max(120);
const pwField = z.string().min(8).max(200);
const signupBody = z.object({ email: emailField, password: pwField, name: z.string().trim().max(60).optional() });
const loginBody = z.object({ email: emailField, password: z.string().min(1).max(200) });
const forgotBody = z.object({ email: emailField, lang: z.string().regex(LANG).optional() });
const resetBody = z.object({ token: z.string().min(20).max(100), password: pwField });

type Handler = (req: Request, params: string[], url: URL) => Promise<Response>;

export const guestRoutes = (requireOnline: () => void): [string, RegExp, Handler][] => [
  ['GET', /^public\/me$/, async req => {
    const g = await currentGuest(req);
    return json({ guest: g ? pub(g) : null, line: lineConfigured() || lineMock() });
  }],
  ['POST', /^public\/signup$/, async req => {
    requireOnline();
    await rateLimit('signup:' + clientIp(req), 10, 60 * 60);
    const b = await body(req, signupBody);
    const hash = await hashPw(b.password);
    const rows = await db.query<{ id: string }>(
      `insert into guests (id, email, pass_hash, name, first) values ($1, $2, $3, $4, $4) on conflict (email) do nothing returning id`,
      [newId(), b.email, hash, b.name || '']);
    if (!rows.length) throw new HttpError(409, 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบ', 'email-taken');
    return json({ ok: true }, 201, { 'set-cookie': sessionCookie(req, rows[0].id) });
  }],
  ['POST', /^public\/login$/, async req => {
    requireOnline();
    const b = await body(req, loginBody);
    await rateLimit('glogin:' + clientIp(req), 20, 15 * 60);
    await rateLimit('glogin:' + b.email, 8, 15 * 60);
    const [g] = await db.query<{ id: string; pass_hash: string | null }>(`select id, pass_hash from guests where email = $1`, [b.email]);
    if (!(await checkPw(b.password, g?.pass_hash ?? null))) throw new HttpError(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง', 'bad-login');
    await db.query(`update guests set last_login = now() where id = $1`, [g.id]);
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie(req, g.id) });
  }],
  ['POST', /^public\/logout$/, async req => json({ ok: true }, 200, { 'set-cookie': clear(req, COOKIE) })],

  // Password reset: always answers OK so the page never reveals which emails have accounts.
  ['POST', /^public\/forgot$/, async req => {
    requireOnline();
    const b = await body(req, forgotBody);
    await rateLimit('forgot:' + clientIp(req), 5, 60 * 60);
    await rateLimit('forgot:' + b.email, 3, 60 * 60);
    const [g] = await db.query<{ id: string }>(`select id from guests where email = $1 and pass_hash is not null`, [b.email]);
    if (g) {
      const token = randomBytes(24).toString('base64url');
      await db.query(`delete from guest_tokens where guest_id = $1 and kind = 'reset'`, [g.id]);
      await db.query(`insert into guest_tokens (token_hash, guest_id, kind, expires) values ($1, $2, 'reset', now() + interval '1 hour')`, [tokenHash(token), g.id]);
      const link = `${new URL(req.url).origin}/book?reset=${token}${b.lang ? '&lang=' + b.lang : ''}`;
      const words = b.lang === 'en' ? ['Reset your password', 'Tap the link below within 1 hour to set a new password.', 'Set a new password']
        : b.lang === 'zh' ? ['重设密码', '请在 1 小时内点击下方链接设置新密码。', '设置新密码']
        : ['ตั้งรหัสผ่านใหม่', 'กดลิงก์ด้านล่างภายใน 1 ชั่วโมงเพื่อตั้งรหัสผ่านใหม่', 'ตั้งรหัสผ่านใหม่'];
      const sent = await sendMail([b.email], `${VENUE.name} · ${words[0]}`,
        `<div style="font-family:system-ui,sans-serif;max-width:480px"><h2>${VENUE.name}</h2><p>${words[1]}</p><p><a href="${link}">${words[2]}</a></p></div>`);
      // Without email set up, show the link in the local server log so the flow can be tried. Never on Vercel.
      if (!sent && !process.env.VERCEL) console.log(`[dev] password reset link for ${b.email}: ${link}`);
    }
    return json({ ok: true });
  }],
  ['POST', /^public\/reset$/, async req => {
    requireOnline();
    const b = await body(req, resetBody);
    await rateLimit('reset:' + clientIp(req), 10, 60 * 60);
    const [t] = await db.query<{ guest_id: string }>(
      `delete from guest_tokens where token_hash = $1 and kind = 'reset' and expires > now() returning guest_id`, [tokenHash(b.token)]);
    if (!t) throw new HttpError(400, 'ลิงก์นี้หมดอายุหรือถูกใช้ไปแล้ว', 'reset-expired');
    await db.query(`update guests set pass_hash = $1, last_login = now() where id = $2`, [await hashPw(b.password), t.guest_id]);
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie(req, t.guest_id) });
  }],

  // LINE Login (OAuth 2.0 / OpenID Connect). state + nonce live in a short signed cookie.
  ['GET', /^public\/line\/start$/, async (req, _p, url) => {
    requireOnline();
    const lang = LANG.test(url.searchParams.get('lang') || '') ? url.searchParams.get('lang')! : 'th';
    const state = randomBytes(16).toString('base64url'), nonce = randomBytes(16).toString('base64url');
    const v = `${state}.${nonce}.${lang}`;
    const stateCookie = `${STATE}=${v}.${sign(v)}; Path=/api/public/line; HttpOnly; SameSite=Lax; Max-Age=600${secure(req)}`;
    if (!lineConfigured()) {
      if (!lineMock()) return redirect(`/book?lang=${lang}&login=line-off`, []);
      return redirect(`/api/public/line/callback?code=mock&state=${state}`, [stateCookie]);
    }
    const q = new URLSearchParams({
      response_type: 'code', client_id: process.env.LINE_CHANNEL_ID!, redirect_uri: callbackUrl(req), state, nonce,
      scope: process.env.LINE_SCOPE || 'profile openid', ui_locales: lang === 'zh' ? 'zh-CN' : lang,
      // Offer the restaurant's LINE Official Account (linked to the channel) as a friend: 'normal' is a switch on the consent
      // screen. 'aggressive' adds a separate screen that, in the LINE app, can leave guests in the OA chat instead of the booking page.
      bot_prompt: process.env.LINE_BOT_PROMPT || 'normal',
    });
    return redirect(`https://access.line.me/oauth2/v2.1/authorize?${q}`, [stateCookie]);
  }],
  ['GET', /^public\/line\/callback$/, async (req, _p, url) => {
    const raw = cookie(req, STATE) || '';
    const [state, nonce, lang, mac] = raw.split('.');
    const back = (q: string, cookies: string[] = []) => redirect(`/book?lang=${LANG.test(lang || '') ? lang : 'th'}${q}`, [clear(req, STATE).replace('Path=/', 'Path=/api/public/line'), ...cookies]);
    const code = url.searchParams.get('code');
    if (!state || !mac || !same(mac, sign(`${state}.${nonce}.${lang}`)) || url.searchParams.get('state') !== state || !code) return back('&login=failed');
    try {
      const p = code === 'mock' && lineMock() && !lineConfigured()
        ? { sub: 'U-mock-0001', name: 'LINE Tester', picture: null, email: null }
        : await lineProfile(req, code, nonce);
      const id = await upsertLine(p);
      return back('', [sessionCookie(req, id)]);
    } catch (e) {
      console.error('LINE login failed', e);
      return back('&login=failed');
    }
  }],
];

/** Remember the details used on a booking so the next one is prefilled. */
export async function rememberDetails(id: string, d: { first: string; last: string; cc: string; phone: string }) {
  // The email typed on a booking is not attached to the account: it could block that address from signing up later.
  await db.query(`update guests set first = $2, last = $3, cc = $4, phone = $5 where id = $1`, [id, d.first, d.last, d.cc, d.phone]);
}

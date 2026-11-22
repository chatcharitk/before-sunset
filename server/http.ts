import type { ZodType } from 'zod';

export class HttpError extends Error {
  /** `code` lets the guest page show the message in the guest's language. */
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

/** Parse a JSON body against a schema. Requiring the JSON content type also blocks cross-site form posts. */
export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  if (!(req.headers.get('content-type') || '').includes('application/json')) throw new HttpError(415, 'Expected application/json');
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, 'Invalid JSON'); }
  const r = schema.safeParse(raw);
  if (!r.success) throw new HttpError(400, 'ข้อมูลไม่ถูกต้อง: ' + r.error.issues.map(i => `${i.path.join('.') || 'body'} ${i.message}`).join(', '));
  return r.data;
}

export const clientIp = (req: Request) =>
  (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';

export function cookie(req: Request, name: string) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

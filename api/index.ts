// Single Vercel Function for the whole API; vercel.json rewrites /api/* here.
import { handle } from '../server/router.js';

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;

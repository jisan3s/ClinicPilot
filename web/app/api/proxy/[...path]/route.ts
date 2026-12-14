import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { API_URL, COOKIE } from '@/lib/api';

// Only these API areas can be reached from the browser through the proxy.
const ALLOWED = new Set(['leads', 'messages', 'metrics', 'inbox']);

async function handler(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  if (!path?.length || !ALLOWED.has(path[0])) {
    return NextResponse.json({ message: 'Not allowed' }, { status: 403 });
  }

  const url = new URL(req.url);
  const target = `${API_URL}/${path.map(encodeURIComponent).join('/')}${url.search}`;

  const token = (await cookies()).get(COOKIE)?.value;
  const headers: Record<string, string> = {};
  const contentType = req.headers.get('content-type');
  if (contentType) headers['Content-Type'] = contentType;
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const hasBody = !['GET', 'HEAD'].includes(req.method);
  const res = await fetch(target, {
    method: req.method,
    headers,
    body: hasBody ? await req.text() : undefined,
    cache: 'no-store',
  });

  return new NextResponse(await res.text(), {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}

export { handler as GET, handler as POST, handler as PATCH };
import { NextResponse } from 'next/server';
import { API_URL, COOKIE } from '@/lib/api';

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const tooMany = res.status === 429;
    return NextResponse.json(
      { error: tooMany ? 'Too many attempts. Wait a minute and try again.' : 'Invalid email or password' },
      { status: tooMany ? 429 : 401 },
    );
  }

  const data = await res.json();
  const out = NextResponse.json({ user: data.user });
  out.cookies.set(COOKIE, data.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 8 * 60 * 60,
  });
  return out;
}
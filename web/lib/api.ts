import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

export const API_URL = process.env.API_URL ?? 'http://localhost:4000';
export const COOKIE = 'cp_token';

export async function apiGet<T>(path: string): Promise<T> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) redirect('/login');

  const res = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (res.status === 401) redirect('/login');
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`API request failed (${res.status}) for ${path}`);
  return res.json() as Promise<T>;
}
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { API_URL, COOKIE } from '@/lib/api';
import { LoginForm } from './login-form';

export const instant = false;

export default async function LoginPage() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) {
    // Validate the session so an expired cookie cannot cause a redirect loop.
    const session = await fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }).catch(() => null);
    if (session?.ok) redirect('/leads');
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-semibold">ClinicPilot</h1>
        <p className="mb-6 text-sm text-slate-500">Sign in to manage patient enquiries.</p>
        <LoginForm />
        <p className="mt-6 text-xs text-slate-400">
          Demo only, with synthetic data. Try owner@mintleaf.test / Demo1234!
        </p>
      </div>
    </main>
  );
}
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, apiGet } from '@/lib/api';
import { Nav } from '@/components/nav';

export const instant = false;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await cookies()).get(COOKIE)) redirect('/login');
  const me = await apiGet<{ role: string }>('/auth/me');

  return (
    <>
      <Nav role={me.role} />
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}
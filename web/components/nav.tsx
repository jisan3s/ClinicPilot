'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

const links = [
  { href: '/leads', label: 'Leads' },
  { href: '/inbox', label: 'Inbox' },
  { href: '/metrics', label: 'Metrics' },
];

export function Nav({ role }: { role: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/');
    router.refresh();
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <span className="font-semibold">ClinicPilot</span>
          <nav className="flex gap-4 text-sm">
            {links.map((l) => (
              <Link key={l.href} href={l.href}
                className={pathname.startsWith(l.href) ? 'font-semibold text-slate-900' : 'text-slate-500 hover:text-slate-900'}>
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{role.toLowerCase()}</span>
          <button onClick={logout} className="cursor-pointer hover:text-slate-900">Log out</button>
        </div>
      </div>
    </header>
  );
}

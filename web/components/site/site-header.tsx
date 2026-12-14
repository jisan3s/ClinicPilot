import Link from "next/link";
import { Suspense } from "react";
import { AuthAction } from "./auth-action";
export function SiteHeader() {
  return (
    <header className="header">
      <div className="container header-inner">
        <Link className="logo" href="/" aria-label="Mintleaf Dental home">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path
              d="M26 5C9 3 2 12 8 22c10 6 19-1 18-17Z"
              fill="currentColor"
            />
            <path d="m6 27 14-14" stroke="#fff" strokeWidth="2" />
          </svg>
          Mintleaf<span>Dental</span>
        </Link>
        <Suspense
          fallback={
            <Link className="button" href="/login">
              Login
            </Link>
          }
        >
          <AuthAction />
        </Suspense>
      </div>
    </header>
  );
}

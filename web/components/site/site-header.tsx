import Link from "next/link";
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
        <nav aria-label="Main navigation">
          <Link href="/">Home</Link>
          <Link href="/services">Services</Link>
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <Link className="button" href="/contact">
          Book now
        </Link>
      </div>
    </header>
  );
}

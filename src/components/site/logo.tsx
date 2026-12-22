import Link from 'next/link';

/**
 * Brand mark: a shield formed from a scanning bracket with a pulse line.
 * Pure SVG with the brand gradient so it scales crisply and themes cleanly.
 */
export function Logo({ withWordmark = true }: { withWordmark?: boolean }): React.ReactElement {
  return (
    <Link
      href="/"
      className="group inline-flex items-center gap-2.5"
      aria-label="VulnSift — home"
    >
      <span className="relative grid h-9 w-9 place-items-center">
        <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden="true">
          <defs>
            <linearGradient id="logoGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="rgb(52 211 153)" />
              <stop offset="100%" stopColor="rgb(34 211 238)" />
            </linearGradient>
          </defs>
          <path
            d="M20 3 6 8v9c0 8.4 5.6 13.9 14 16.8C28.4 30.9 34 25.4 34 17V8L20 3Z"
            fill="rgb(52 211 153 / 0.12)"
            stroke="url(#logoGrad)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M13 18h3l2 4 3-8 2 4h3"
            fill="none"
            stroke="url(#logoGrad)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="absolute inset-0 -z-10 rounded-full bg-brand/30 opacity-0 blur-lg transition-opacity duration-300 group-hover:opacity-100" />
      </span>
      {withWordmark && (
        <span className="text-[15px] font-semibold tracking-tight text-fg">
          Vuln<span className="text-brand">Sift</span>
        </span>
      )}
    </Link>
  );
}

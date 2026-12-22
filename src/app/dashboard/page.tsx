import Link from 'next/link';
import { Logo } from '@/components/site/logo';
import { ScanLine, Sparkles, GitPullRequest, ArrowRight } from '@/components/icons';

/**
 * Dashboard placeholder.
 *
 * Still to build:
 *   - Real auth (NextAuth.js with GitHub provider)
 *   - Pull the signed-in user's installations and recent scans from Prisma
 *   - Show usage/quota and let them toggle which detectors are active
 */
export default function Dashboard(): React.ReactElement {
  return (
    <main className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-grid opacity-50" />
      <div className="container-x py-10">
        <div className="flex items-center justify-between">
          <Logo />
          <Link href="/" className="text-sm text-muted transition-colors hover:text-fg">
            ← Home
          </Link>
        </div>

        <header className="mt-12">
          <span className="chip">
            <Sparkles className="h-3.5 w-3.5 text-brand" /> Coming soon
          </span>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-3 max-w-xl text-muted">
            GitHub auth, live scan history, usage and quotas, and per-detector
            toggles will land here. In the meantime, use the local review tool to
            evaluate findings and build your dataset.
          </p>
        </header>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {[
            { icon: GitPullRequest, label: 'Connected repos', value: '—' },
            { icon: ScanLine, label: 'Scans this month', value: '—' },
            { icon: Sparkles, label: 'Findings surfaced', value: '—' },
          ].map((s) => (
            <div key={s.label} className="card">
              <s.icon className="h-5 w-5 text-brand" />
              <div className="mt-4 text-3xl font-semibold text-fg">{s.value}</div>
              <div className="mt-1 text-sm text-muted">{s.label}</div>
            </div>
          ))}
        </div>

        <section className="mt-6 rounded-2xl border border-line/70 bg-surface/40 p-7">
          <h2 className="text-lg font-semibold">Local tooling</h2>
          <p className="mt-2 max-w-lg text-sm text-muted">
            While you&apos;re iterating on the scanner, use the review tool to
            evaluate findings and build your evaluation dataset.
          </p>
          <Link href="/review" className="btn-primary mt-5 inline-flex">
            Open review tool <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </div>
    </main>
  );
}

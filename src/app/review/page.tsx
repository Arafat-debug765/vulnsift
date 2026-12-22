import Link from 'next/link';
import { listScans } from '@/server/review-store';
import { Logo } from '@/components/site/logo';
import { ScanLine, Check, ArrowRight } from '@/components/icons';

export const dynamic = 'force-dynamic'; // always read fresh from disk

export default async function ReviewIndex(): Promise<React.ReactElement> {
  const scans = await listScans();

  return (
    <main className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-grid opacity-40" />
      <div className="container-x max-w-3xl py-10">
        <div className="flex items-center justify-between">
          <Logo />
          <Link href="/dashboard" className="text-sm text-muted transition-colors hover:text-fg">
            ← Dashboard
          </Link>
        </div>

        <header className="mb-8 mt-12">
          <span className="chip">
            <ScanLine className="h-3.5 w-3.5 text-brand" /> Evaluation tool
          </span>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight">Review scans</h1>
          <p className="mt-2 text-muted">
            Judge each finding to build your evaluation dataset. Verdicts are saved
            to <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-sm text-fg">scan-results/judgments.csv</code>.
          </p>
        </header>

        {scans.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="space-y-2.5">
            {scans.map((s) => {
              const progressPct =
                s.findingsCount === 0
                  ? 0
                  : Math.round((s.reviewedCount / s.findingsCount) * 100);
              const done = s.reviewedCount === s.findingsCount && s.findingsCount > 0;
              return (
                <li key={s.scanId}>
                  <Link
                    href={`/review/${encodeURIComponent(s.scanId)}`}
                    className="group flex items-center justify-between gap-4 rounded-xl border border-line/70 bg-surface/50 p-4 transition-all hover:-translate-y-0.5 hover:border-faint"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-fg">{s.repo}</div>
                      <div className="text-sm text-faint">
                        {new Date(s.scannedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {s.findingsCount === 0 ? (
                        <span className="text-sm text-faint">No findings</span>
                      ) : done ? (
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-brand">
                          <Check className="h-4 w-4" /> {s.reviewedCount}/{s.findingsCount}
                        </span>
                      ) : (
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-line">
                            <div className="h-full rounded-full bg-brand" style={{ width: `${progressPct}%` }} />
                          </div>
                          <span className="text-sm text-muted">
                            {s.reviewedCount}/{s.findingsCount}
                          </span>
                        </div>
                      )}
                      <ArrowRight className="h-4 w-4 text-faint transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

function EmptyState(): React.ReactElement {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface/30 p-10 text-center">
      <p className="text-fg">No scans yet.</p>
      <p className="mt-2 text-sm text-muted">
        Run a scan with JSON output to populate this page:
      </p>
      <pre className="mt-4 inline-block rounded-lg bg-bg px-3 py-2 text-left font-mono text-xs text-muted">
        npm run scan -- /path/to/repo --json &gt; scan-results/my-repo.json
      </pre>
    </div>
  );
}

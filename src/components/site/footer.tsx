import Link from 'next/link';
import { Logo } from './logo';
import { Github } from '@/components/icons';

export function Footer({ repoUrl }: { repoUrl: string }): React.ReactElement {
  const year = 2026;
  return (
    <footer className="relative border-t border-line/70">
      <div className="container-x grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
            AI-powered security review on every pull request. Semgrep for recall,
            Claude for precision — real findings, minimal noise.
          </p>
          <a
            href={repoUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex items-center gap-2 text-sm text-muted transition-colors hover:text-fg"
          >
            <Github className="h-4 w-4" /> Star the repo
          </a>
        </div>

        <nav aria-label="Product">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-faint">Product</h3>
          <ul className="mt-4 space-y-3 text-sm text-muted">
            <li><Link href="/#features" className="hover:text-fg">Features</Link></li>
            <li><Link href="/#how" className="hover:text-fg">How it works</Link></li>
            <li><Link href="/#pricing" className="hover:text-fg">Pricing</Link></li>
            <li><Link href="/review" className="hover:text-fg">Review tool</Link></li>
          </ul>
        </nav>

        <nav aria-label="Resources">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-faint">Resources</h3>
          <ul className="mt-4 space-y-3 text-sm text-muted">
            <li><a href={`${repoUrl}/blob/main/README.md`} target="_blank" rel="noreferrer" className="hover:text-fg">Documentation</a></li>
            <li><a href={`${repoUrl}/tree/main/skills/vulnsift/rules`} target="_blank" rel="noreferrer" className="hover:text-fg">Semgrep rules</a></li>
            <li><a href={`${repoUrl}/issues`} target="_blank" rel="noreferrer" className="hover:text-fg">Report an issue</a></li>
            <li><Link href="/#faq" className="hover:text-fg">FAQ</Link></li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-line/70">
        <div className="container-x flex flex-col items-center justify-between gap-3 py-6 text-xs text-faint sm:flex-row">
          <p>© {year} VulnSift · MIT licensed</p>
          <p>Built for indie hackers and small teams.</p>
        </div>
      </div>
    </footer>
  );
}

import { Navbar } from '@/components/site/navbar';
import { Footer } from '@/components/site/footer';
import { HeroBackground } from '@/components/site/hero-background';
import { HeroVisual } from '@/components/site/hero-visual';
import { Reveal } from '@/components/site/reveal';
import {
  ShieldCheck,
  KeyRound,
  Lock,
  Bug,
  Link2,
  Database,
  Globe,
  Cookie,
  Bolt,
  GitPullRequest,
  ScanLine,
  Sparkles,
  Check,
  ArrowRight,
  Github,
  Terminal,
} from '@/components/icons';

// `||` not `??`: an env var set to "" (common in hosting dashboards) must
// still fall back, or every link becomes a bare https://github.com.
const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL || 'https://github.com/Arafat-debug765/vulnsift';
// No GitHub App is published yet, so "Install" points at the Action setup.
const ACTION_SETUP_URL = `${REPO_URL}#use-it-as-a-github-action-2-minutes-nothing-to-host`;

export default function Home(): React.ReactElement {
  const installUrl = process.env.NEXT_PUBLIC_GITHUB_APP_INSTALL_URL || ACTION_SETUP_URL;

  return (
    <>
      <Navbar installUrl={installUrl} repoUrl={REPO_URL} />

      <main id="main">
        {/* ================= HERO ================= */}
        <section className="relative overflow-hidden pb-24 pt-28 sm:pt-36">
          <div className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute inset-0 bg-grid" />
            <HeroBackground />
            <div className="absolute left-1/2 top-0 -z-10 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-brand/10 blur-[120px]" />
          </div>

          <div className="container-x grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <Reveal as="div" className="chip">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
                </span>
                Semgrep&nbsp;+&nbsp;Claude · free for public repos
              </Reveal>

              <Reveal as="h1" delay={60} className="mt-6 text-balance text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
                <span className="text-gradient">Catch security bugs</span>
                <br />
                before they ship.
              </Reveal>

              <Reveal as="p" delay={120} className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
                AI-powered security review on every pull request. Semgrep finds the
                candidates, Claude kills the false positives, and you get real,
                exploitable findings as PR comments — not enterprise SAST noise.
              </Reveal>

              <Reveal as="div" delay={180} className="mt-9 flex flex-wrap items-center gap-3">
                <a href={installUrl} className="btn-primary">
                  <Github className="h-4 w-4" /> Install on GitHub
                </a>
                <a href="#how" className="btn-ghost">
                  See how it works <ArrowRight className="h-4 w-4" />
                </a>
              </Reveal>

              <Reveal as="ul" delay={240} className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
                {['~$0.07 per scan', 'Low false-positive rate', 'No config required'].map((t) => (
                  <li key={t} className="inline-flex items-center gap-2">
                    <Check className="h-4 w-4 text-brand" /> {t}
                  </li>
                ))}
              </Reveal>
            </div>

            <Reveal delay={160} className="lg:pl-6">
              <HeroVisual />
            </Reveal>
          </div>
        </section>

        {/* ================= TRUST MARQUEE ================= */}
        <section className="border-y border-line/60 bg-surface/30 py-6">
          <div className="container-x">
            <p className="text-center text-xs font-medium uppercase tracking-wider text-faint">
              Tuned for the stacks indie hackers actually ship
            </p>
            <div className="group relative mt-5 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
              <div className="flex w-max animate-marquee gap-10 pr-10 text-sm font-medium text-muted">
                {[...STACKS, ...STACKS].map((s, i) => (
                  <span key={i} className="whitespace-nowrap">{s}</span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ================= FEATURES ================= */}
        <section id="features" className="relative py-24">
          <div className="container-x">
            <SectionHeading
              eyebrow="Detection coverage"
              title="What it catches"
              subtitle="A focused ruleset for the vulnerability classes that actually bite small teams — each candidate double-checked by Claude in context before it reaches your PR."
            />

            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f, i) => (
                <Reveal key={f.title} delay={i * 60}>
                  <FeatureCard {...f} />
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ================= HOW IT WORKS ================= */}
        <section id="how" className="relative border-y border-line/60 bg-surface/20 py-24">
          <div className="container-x">
            <SectionHeading
              eyebrow="The pipeline"
              title="Recall from Semgrep. Precision from Claude."
              subtitle="Static analysis is fast and thorough but noisy. An LLM is smart but slow and expensive to run on everything. Chaining them gives you the best of both — usable on real PRs without tuning developers out."
            />

            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <Reveal key={s.title} delay={i * 90}>
                  <StepCard index={i + 1} {...s} last={i === STEPS.length - 1} />
                </Reveal>
              ))}
            </div>

            {/* PR comment demo */}
            <Reveal delay={120} className="mx-auto mt-16 max-w-3xl">
              <PrCommentDemo />
            </Reveal>
          </div>
        </section>

        {/* ================= STATS ================= */}
        <section className="py-20">
          <div className="container-x grid gap-6 rounded-3xl border border-line/70 bg-surface/40 p-8 sm:grid-cols-3">
            {STATS.map((s, i) => (
              <Reveal key={s.label} delay={i * 80} className="text-center">
                <div className="text-4xl font-semibold text-brand-gradient sm:text-5xl">{s.value}</div>
                <div className="mt-2 text-sm text-muted">{s.label}</div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ================= PRICING ================= */}
        <section id="pricing" className="relative py-24">
          <div className="container-x">
            <SectionHeading
              eyebrow="Pricing"
              title="Free for open source. Fair for the rest."
              subtitle="Public repositories are always free. Private repos are a flat rate — no per-seat pricing, no annual lock-in."
            />

            <div className="mx-auto mt-14 grid max-w-4xl gap-6 md:grid-cols-2">
              <Reveal>
                <PricingCard
                  name="Free"
                  price="$0"
                  period="forever"
                  desc="For public repositories and trying it out."
                  features={['Unlimited public repos', 'Semgrep + Claude pipeline', 'PR comments with fixes', 'Community Semgrep rules']}
                  cta="Install on GitHub"
                  href={installUrl}
                />
              </Reveal>
              <Reveal delay={90}>
                <PricingCard
                  featured
                  name="Pro"
                  price="$19"
                  period="/ repo / month"
                  desc="For private repos and teams shipping fast."
                  features={['Everything in Free', 'Private repositories', 'Priority scan queue', 'Custom rule packs', 'Usage dashboard']}
                  cta="Start with Pro"
                  href={installUrl}
                />
              </Reveal>
            </div>
          </div>
        </section>

        {/* ================= FAQ ================= */}
        <section id="faq" className="border-t border-line/60 bg-surface/20 py-24">
          <div className="container-x max-w-3xl">
            <SectionHeading eyebrow="FAQ" title="Questions, answered" />
            <div className="mt-10 divide-y divide-line/70 rounded-2xl border border-line/70 bg-surface/40">
              {FAQS.map((f, i) => (
                <Reveal key={f.q} delay={i * 40}>
                  <details className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
                    <summary className="flex cursor-pointer items-center justify-between gap-4 text-sm font-semibold text-fg">
                      {f.q}
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-muted transition-transform group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
                  </details>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ================= FINAL CTA ================= */}
        <section className="relative overflow-hidden py-28">
          <div className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute left-1/2 top-1/2 h-[400px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand/15 blur-[120px]" />
          </div>
          <div className="container-x text-center">
            <Reveal as="h2" className="mx-auto max-w-2xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
              Ship faster.<span className="text-brand-gradient"> Ship safer.</span>
            </Reveal>
            <Reveal as="p" delay={80} className="mx-auto mt-5 max-w-xl text-lg text-muted">
              Install once, and every future pull request gets a security review in
              minutes. Free for public repos — set it up in under five.
            </Reveal>
            <Reveal delay={140} className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <a href={installUrl} className="btn-primary">
                <Github className="h-4 w-4" /> Install on GitHub
              </a>
              <a href={REPO_URL} target="_blank" rel="noreferrer" className="btn-ghost">
                <Terminal className="h-4 w-4" /> Read the docs
              </a>
            </Reveal>
          </div>
        </section>
      </main>

      <Footer repoUrl={REPO_URL} />
    </>
  );
}

/* ============================================================================
   Section content + presentational pieces
   ========================================================================== */

const STACKS = [
  'Next.js',
  'Supabase',
  'Prisma',
  'Vercel',
  'Express',
  'Hono',
  'PostgreSQL',
  'Stripe',
  'tRPC',
  'React',
];

const FEATURES = [
  {
    icon: KeyRound,
    tone: 'warn' as const,
    title: 'Hardcoded secrets',
    desc: 'Anthropic, OpenAI, AWS, Stripe, GitHub, and JWT keys committed to source — including secrets leaking through NEXT_PUBLIC_* vars.',
  },
  {
    icon: Lock,
    tone: 'brand' as const,
    title: 'Missing auth checks',
    desc: 'API routes that read or mutate data without verifying the caller — the single most common bug in indie-hacker backends.',
  },
  {
    icon: Database,
    tone: 'cyan' as const,
    title: 'IDOR in queries',
    desc: 'Insecure direct object references in Prisma and raw SQL where a user-supplied id is trusted without an ownership check.',
  },
  {
    icon: Globe,
    tone: 'violet' as const,
    title: 'SSRF & open redirects',
    desc: 'User-controlled URLs passed to fetch or redirect that let attackers reach internal services or phish your users.',
  },
  {
    icon: Bug,
    tone: 'danger' as const,
    title: 'SQL & command injection',
    desc: 'Raw queries and eval/exec calls built from untrusted input — the classics that still ship in production every week.',
  },
  {
    icon: Cookie,
    tone: 'brand' as const,
    title: 'Insecure config',
    desc: 'Wildcard CORS, missing cookie flags, weak JWT settings, and other misconfigurations that quietly widen your attack surface.',
  },
];

const STEPS = [
  {
    icon: GitPullRequest,
    title: 'Open a pull request',
    desc: 'The GitHub App picks up the event and pulls only the files changed in your diff — no full-repo re-scans, no waiting.',
  },
  {
    icon: ScanLine,
    title: 'Semgrep finds candidates',
    desc: 'A focused custom ruleset runs in seconds, surfacing 10–50 potential issues with high recall and deterministic results.',
  },
  {
    icon: Sparkles,
    title: 'Claude filters & explains',
    desc: 'Each candidate is judged in context. False positives are dropped; real issues arrive as a clear comment with a suggested fix.',
  },
];

const STATS = [
  { value: '~$0.07', label: 'Average cost per PR scan' },
  { value: '< 60s', label: 'Typical scan time on a diff' },
  { value: '8+', label: 'Vulnerability classes covered' },
];

const FAQS = [
  {
    q: 'How is this different from Semgrep or Snyk on their own?',
    a: 'Static analysis alone is noisy — you spend more time dismissing false positives than fixing bugs. We keep Semgrep as the recall engine, then run every candidate through Claude to reject the false positives and explain the real ones in plain language, with a fix. You get signal, not a wall of warnings.',
  },
  {
    q: 'What does it cost to run?',
    a: 'A measured scan with 4 candidates used about 4,500 input and 2,500 output tokens on Claude — roughly $0.07. Fifty scans a month costs about $3.50 in API fees. Public repositories are free; private repos are a flat $19 per repo per month.',
  },
  {
    q: 'Does my code leave my environment?',
    a: 'Only the changed files in a pull request are sent to the Claude API for analysis, over TLS, and are not used for training. You can also run the CLI scanner entirely locally to iterate on rules and prompts before wiring up the GitHub App.',
  },
  {
    q: 'Can I add my own rules?',
    a: 'Yes. Detection is driven by standard Semgrep YAML rules in the skills/vulnsift/rules/ directory. Drop in your own patterns for your stack, and Claude will filter and explain their findings just like the built-ins.',
  },
  {
    q: 'Which languages and frameworks are supported?',
    a: 'The seed ruleset targets the modern JavaScript/TypeScript stack — Next.js, Express, Hono, Prisma, and friends. Because rules are just Semgrep, you can extend coverage to any language Semgrep supports.',
  },
];

function SectionHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}): React.ReactElement {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <Reveal as="p" className="text-xs font-semibold uppercase tracking-[0.2em] text-brand">
        {eyebrow}
      </Reveal>
      <Reveal as="h2" delay={60} className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </Reveal>
      {subtitle && (
        <Reveal as="p" delay={120} className="mt-4 text-pretty text-base leading-relaxed text-muted">
          {subtitle}
        </Reveal>
      )}
    </div>
  );
}

const TONES: Record<string, string> = {
  brand: 'bg-brand/10 text-brand',
  cyan: 'bg-cyan/10 text-cyan',
  violet: 'bg-violet/10 text-violet',
  warn: 'bg-warn/10 text-warn',
  danger: 'bg-danger/10 text-danger',
};

function FeatureCard({
  icon: Icon,
  title,
  desc,
  tone,
}: {
  icon: (p: { className?: string }) => React.ReactElement;
  title: string;
  desc: string;
  tone: keyof typeof TONES;
}): React.ReactElement {
  return (
    <div className="card group h-full">
      <div className={`grid h-11 w-11 place-items-center rounded-xl ${TONES[tone]}`}>
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-5 text-base font-semibold text-fg">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{desc}</p>
    </div>
  );
}

function StepCard({
  index,
  icon: Icon,
  title,
  desc,
  last,
}: {
  index: number;
  icon: (p: { className?: string }) => React.ReactElement;
  title: string;
  desc: string;
  last: boolean;
}): React.ReactElement {
  return (
    <div className="relative">
      <div className="card h-full">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand/10 font-mono text-sm font-semibold text-brand">
            {index}
          </span>
          <Icon className="h-5 w-5 text-muted" />
        </div>
        <h3 className="mt-5 text-base font-semibold text-fg">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">{desc}</p>
      </div>
      {!last && (
        <ArrowRight className="absolute -right-4 top-1/2 hidden h-6 w-6 -translate-y-1/2 text-faint md:block" />
      )}
    </div>
  );
}

function PrCommentDemo(): React.ReactElement {
  return (
    <div className="glass overflow-hidden rounded-2xl shadow-card">
      <div className="flex items-center gap-2 border-b border-line/70 bg-white/[0.02] px-4 py-3">
        <ShieldCheck className="h-4 w-4 text-brand" />
        <span className="text-sm font-semibold text-fg">VulnSift</span>
        <span className="text-xs text-faint">commented on this pull request</span>
        <span className="ml-auto rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold text-brand">bot</span>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-sm text-muted">
          Scanned <span className="font-mono text-fg">7 changed files</span> · found{' '}
          <span className="font-semibold text-danger">1 high</span> and{' '}
          <span className="font-semibold text-warn">1 medium</span> issue.
        </p>
        <div className="rounded-xl border border-danger/25 bg-danger/[0.06] p-4">
          <div className="flex items-center gap-2">
            <span className="rounded bg-danger/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-danger">high</span>
            <span className="font-mono text-xs text-muted">app/api/users/[id]/route.ts:14</span>
          </div>
          <p className="mt-2 text-sm font-semibold text-fg">IDOR — record read without an ownership check</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            <span className="font-mono text-fg">params.id</span> is passed straight into{' '}
            <span className="font-mono text-fg">findUnique</span>, so any authenticated
            user can read any other user&apos;s record. Scope the query to the session user.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-bg/80 p-3 font-mono text-[11px] leading-5">
            <code>
              <span className="text-danger">- where: {'{'} id: params.id {'}'}</span>
              {'\n'}
              <span className="text-brand">+ where: {'{'} id: params.id, ownerId: session.user.id {'}'}</span>
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
}

function PricingCard({
  name,
  price,
  period,
  desc,
  features,
  cta,
  href,
  featured = false,
}: {
  name: string;
  price: string;
  period: string;
  desc: string;
  features: string[];
  cta: string;
  href: string;
  featured?: boolean;
}): React.ReactElement {
  return (
    <div
      className={`relative flex h-full flex-col rounded-2xl border p-7 ${
        featured
          ? 'border-brand/40 bg-gradient-to-b from-brand/[0.08] to-transparent shadow-glow'
          : 'border-line/70 bg-surface/40'
      }`}
    >
      {featured && (
        <span className="absolute -top-3 right-6 rounded-full bg-brand px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-bg">
          Most popular
        </span>
      )}
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">{name}</h3>
      <div className="mt-3 flex items-end gap-1">
        <span className="text-4xl font-semibold text-fg">{price}</span>
        <span className="pb-1 text-sm text-faint">{period}</span>
      </div>
      <p className="mt-3 text-sm text-muted">{desc}</p>
      <ul className="mt-6 space-y-3">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-sm text-fg">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            {f}
          </li>
        ))}
      </ul>
      <a href={href} className={`mt-8 ${featured ? 'btn-primary' : 'btn-ghost'} w-full`}>
        {cta} <ArrowRight className="h-4 w-4" />
      </a>
    </div>
  );
}

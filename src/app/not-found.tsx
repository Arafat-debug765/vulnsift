import Link from 'next/link';
import { Logo } from '@/components/site/logo';
import { ArrowRight } from '@/components/icons';

export default function NotFound(): React.ReactElement {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-6">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-grid opacity-60" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 -z-10 h-80 w-[540px] -translate-x-1/2 rounded-full bg-brand/10 blur-[120px]" />
      <div className="text-center">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <p className="font-mono text-7xl font-semibold text-brand-gradient">404</p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">This page slipped past the scanner</h1>
        <p className="mx-auto mt-3 max-w-md text-muted">
          The page you&apos;re looking for doesn&apos;t exist or has moved.
        </p>
        <Link href="/" className="btn-primary mt-8 inline-flex">
          Back to home <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </main>
  );
}

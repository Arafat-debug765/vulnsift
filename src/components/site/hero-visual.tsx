'use client';

import { useRef, type PointerEvent } from 'react';
import { ShieldCheck, Bug, KeyRound, Check } from '@/components/icons';

/**
 * The hero's 3D showpiece: a floating "scanned file" panel that tilts toward
 * the pointer, with an animated scan line and findings surfacing in 3D space.
 * Tilt is pointer-driven (disabled on touch); the float/scan loops are CSS,
 * so reduced-motion users get a calm static composition.
 */
export function HeroVisual(): React.ReactElement {
  const ref = useRef<HTMLDivElement | null>(null);

  const onMove = (e: PointerEvent<HTMLDivElement>): void => {
    const el = ref.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `rotateY(${px * 12}deg) rotateX(${-py * 12}deg)`;
  };
  const reset = (): void => {
    const el = ref.current;
    if (el) el.style.transform = 'rotateY(0deg) rotateX(0deg)';
  };

  return (
    <div className="perspective relative mx-auto w-full max-w-lg" aria-hidden="true">
      {/* ambient glow */}
      <div className="absolute -inset-10 -z-10 rounded-full bg-brand/10 blur-3xl" />

      <div
        ref={ref}
        onPointerMove={onMove}
        onPointerLeave={reset}
        className="preserve-3d animate-float-slow transition-transform duration-200 ease-out"
      >
        {/* Main scanned-file panel */}
        <div className="glass card relative overflow-hidden rounded-2xl p-0 shadow-card">
          {/* window chrome */}
          <div className="flex items-center gap-2 border-b border-line/70 bg-white/[0.02] px-4 py-3">
            <span className="h-3 w-3 rounded-full bg-danger/70" />
            <span className="h-3 w-3 rounded-full bg-warn/70" />
            <span className="h-3 w-3 rounded-full bg-brand/70" />
            <span className="ml-2 font-mono text-xs text-faint">app/api/users/[id]/route.ts</span>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold text-brand">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" /> scanning
            </span>
          </div>

          {/* code with animated scan line */}
          <div className="relative overflow-hidden">
            <pre className="overflow-hidden px-4 py-4 font-mono text-[11px] leading-5 text-muted">
              <code>
                <span className="text-violet">export async function</span>{' '}
                <span className="text-cyan">GET</span>(req, {'{ params }'}) {'{'}
                {'\n'}  <span className="text-faint">{'// no auth check before DB read'}</span>
                {'\n'}  <span className="text-violet">const</span> user ={' '}
                <span className="text-cyan">await</span> db.user.findUnique({'{'}
                {'\n'}    where: {'{'} id: params.id {'}'},
                {'\n'}  {'}'});
                {'\n'}  <span className="text-violet">return</span> Response.json(user);
                {'\n'}{'}'}
              </code>
            </pre>
            {/* scan line */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-8 animate-scan-line bg-gradient-to-b from-brand/25 to-transparent" />
          </div>

          {/* finding banner */}
          <div className="flex items-start gap-3 border-t border-line/70 bg-danger/[0.06] px-4 py-3">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-danger/15 text-danger">
              <Bug className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-semibold text-fg">
                IDOR · missing authorization
                <span className="ml-2 rounded bg-danger/15 px-1.5 py-0.5 text-[10px] font-medium text-danger">high</span>
              </p>
              <p className="mt-0.5 text-[11px] leading-4 text-muted">
                Any user can read any record by changing <span className="font-mono text-fg">params.id</span>. Verify ownership before the query.
              </p>
            </div>
          </div>
        </div>

        {/* Floating badge: verified secure */}
        <div
          className="absolute -right-6 -top-6 animate-float"
          style={{ transform: 'translateZ(60px)' }}
        >
          <div className="glass flex items-center gap-2 rounded-xl px-3 py-2 shadow-card">
            <ShieldCheck className="h-4 w-4 text-brand" />
            <span className="text-xs font-semibold text-fg">Claude verified</span>
          </div>
        </div>

        {/* Floating badge: secret caught */}
        <div
          className="absolute -bottom-6 -left-6 animate-float-slow"
          style={{ transform: 'translateZ(48px)' }}
        >
          <div className="glass flex items-center gap-2 rounded-xl px-3 py-2 shadow-card">
            <KeyRound className="h-4 w-4 text-muted" />
            <span className="text-xs font-semibold text-fg">3 secrets flagged</span>
          </div>
        </div>

        {/* Floating badge: false positives filtered */}
        <div
          className="absolute -bottom-3 right-4 hidden animate-float sm:block"
          style={{ transform: 'translateZ(30px)' }}
        >
          <div className="glass flex items-center gap-2 rounded-xl px-3 py-2 shadow-card">
            <Check className="h-4 w-4 text-muted" />
            <span className="text-xs font-semibold text-fg">12 false positives filtered</span>
          </div>
        </div>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import { Wrench } from 'lucide-react';
import { BASE_PATH, IS_DEV_MODE } from '@/lib/env';

function getApiHostLabel(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api').trim();
  try {
    return new URL(raw).host;
  } catch {
    return raw;
  }
}

export const DevBanner: React.FC = () => {
  if (!IS_DEV_MODE) {
    return null;
  }

  const apiHost = getApiHostLabel();
  const pathLabel = BASE_PATH || '/dev';

  return (
    <div
      role="status"
      aria-label="Môi trường phát triển"
      className="w-full bg-slate-900 text-amber-300 border-b border-amber-400/40 px-4 py-1.5 text-xs font-semibold"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-950">
            <Wrench className="h-3 w-3" />
            DEV MODE
          </span>
          <span className="text-slate-200">
            Môi trường thử nghiệm (<code className="font-mono text-amber-300">{pathLabel}</code>) — tách biệt hoàn toàn với bản Production.
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          API: <span className="text-sky-300">{apiHost}</span>
        </span>
      </div>
    </div>
  );
};

export default DevBanner;

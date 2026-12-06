import React from 'react';
import { Award, Share2, Lock } from 'lucide-react';

/**
 * Result card for optional social sharing (FR-35..FR-37).
 * Shows ONLY display_name, badge, and level — never email or profile quiz answers.
 */
export function ShareResultCard({ displayName, badge, level, shareEnabled, shareUrl }) {
  if (!shareEnabled) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 text-xs text-slate-400 flex items-center gap-2">
        <Lock className="h-4 w-4 text-slate-500" />
        <span>Social sharing is off by default. Enable sharing in Badges & Privacy to generate a public result card.</span>
      </div>
    );
  }

  const linkedInHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    shareUrl || window.location.origin
  )}`;

  return (
    <div className="noir-folder rounded-lg p-5 border border-amber-500/40 max-w-md space-y-3">
      <div className="flex items-center justify-between text-[11px] font-mono uppercase text-amber-400">
        <span>Red Flag: AML Casefiles</span>
        <span>Level {level}</span>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-amber-500/50 bg-amber-500/15 text-amber-300">
          <Award className="h-6 w-6" />
        </div>
        <div>
          <div className="text-base font-bold text-slate-100">{displayName}</div>
          <div className="text-xs text-amber-300 font-semibold">{badge?.name || 'Case Milestone'}</div>
          <div className="text-[11px] text-slate-400">{badge?.description}</div>
        </div>
      </div>
      <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-slate-800">
        <a
          href={linkedInHref}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded bg-[#0a66c2] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
        >
          <Share2 className="h-3.5 w-3.5" />
          Share to LinkedIn
        </a>
        {shareUrl && (
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(shareUrl)}
            className="rounded border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
          >
            Copy Card Link
          </button>
        )}
      </div>
    </div>
  );
}

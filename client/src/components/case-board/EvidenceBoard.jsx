import React from 'react';
import { Pin, Lightbulb } from 'lucide-react';

/**
 * Interactive detective evidence board (SP-15, SP-22).
 * Players pin suspicious clues and see thread connections across stages.
 */
export function EvidenceBoard({
  evidenceItems = [],
  pinnedIds = [],
  onTogglePin,
  boardHistory = [],
  hintText,
  onRequestHint,
  hintLoading,
  hintLabel
}) {
  return (
    <aside className="corkboard-grid rounded-lg border border-slate-800 p-4 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <Pin className="h-4 w-4 text-red-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Evidence Board</h3>
        </div>
        <span className="font-mono text-[11px] text-amber-400">{pinnedIds.length} pinned</span>
      </div>

      {/* Stage clue pinning */}
      <div className="space-y-2">
        <p className="text-[11px] text-slate-400">
          Pin suspicious items from this stage before logging your decision (watch for red herrings):
        </p>
        {evidenceItems.length === 0 ? (
          <p className="text-xs italic text-slate-500">No separate clue cards in this decision stage.</p>
        ) : (
          <div className="space-y-2">
            {evidenceItems.map((item) => {
              const pinned = pinnedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTogglePin(item.id)}
                  className={`w-full text-left rounded border p-2.5 text-xs transition ${
                    pinned
                      ? 'border-red-500/70 bg-red-950/35 text-red-100 shadow-sm'
                      : 'border-slate-700/80 bg-slate-900/75 text-slate-300 hover:border-amber-500/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span>{item.label}</span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono ${
                        pinned ? 'bg-red-500 text-white' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {pinned ? 'PINNED' : 'PIN'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Connected case thread from earlier stages (SP-22) */}
      {boardHistory.length > 0 && (
        <div className="border-t border-slate-800 pt-3">
          <div className="text-[11px] font-mono uppercase text-slate-400 mb-2">Linked Case Thread</div>
          <div className="relative pl-4 space-y-2.5">
            <div className="absolute left-1.5 top-2 bottom-2 w-0.5 bg-gradient-to-b from-red-500 via-amber-500 to-slate-700" />
            {boardHistory.map((entry, idx) => (
              <div key={idx} className="relative text-[11px] text-slate-300 bg-slate-900/80 border border-slate-800 rounded p-2">
                <span className="absolute -left-3.5 top-2.5 h-2 w-2 rounded-full bg-red-400 ring-2 ring-slate-950" />
                <div className="font-semibold text-amber-300">{entry.stageTitle}</div>
                <div className="text-slate-400 mt-0.5">{entry.consequence}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hint system (FR-32..FR-34) */}
      {onRequestHint && (
        <div className="border-t border-slate-800 pt-3 space-y-2">
          <button
            type="button"
            disabled={hintLoading}
            onClick={onRequestHint}
            className="w-full flex items-center justify-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>{hintLoading ? 'Consulting mentor...' : hintLabel || 'Use Hint Nudge'}</span>
          </button>
          {hintText && (
            <div className="rounded border border-amber-500/30 bg-amber-950/30 p-2.5 text-xs text-amber-200">
              <span className="font-semibold">Nudge:</span> {hintText}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

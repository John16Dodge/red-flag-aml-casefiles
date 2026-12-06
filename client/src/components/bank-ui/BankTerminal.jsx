import React, { useState } from 'react';
import { UserCheck, FileText, ArrowRightLeft, Search, AlertTriangle } from 'lucide-react';

export function BankTerminal({ bankScreen, watchlist = [] }) {
  const [tab, setTab] = useState('profile');
  const [query, setQuery] = useState('');

  const profile = bankScreen?.profile || {};
  const documents = bankScreen?.documents || [];
  const transactions = bankScreen?.transactions || [];

  const filteredWatchlist = query.trim()
    ? watchlist.filter((entry) => {
        const q = query.trim().toLowerCase();
        return (
          entry.name.toLowerCase().includes(q) ||
          entry.aliases.some((a) => a.toLowerCase().includes(q)) ||
          entry.country.toLowerCase().includes(q)
        );
      })
    : watchlist;

  const tabs = [
    { id: 'profile', label: 'KYC Profile', icon: UserCheck, count: Object.keys(profile).length },
    { id: 'documents', label: 'Documents', icon: FileText, count: documents.length },
    { id: 'transactions', label: 'Ledger', icon: ArrowRightLeft, count: transactions.length },
    { id: 'watchlist', label: 'Sanctions Screener', icon: Search, count: watchlist.length }
  ];

  return (
    <div className="noir-folder rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center justify-between border-b border-slate-800 bg-[#0d121c] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span>Vanguard Meridian Core Banking Terminal (Fictional)</span>
        </div>
        <div className="flex flex-wrap gap-1 mt-2 sm:mt-0">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
                  tab === t.id
                    ? 'bg-slate-800 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {t.count > 0 && (
                  <span className="rounded bg-slate-900 px-1.5 text-[10px] text-slate-400">{t.count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 text-sm">
        {tab === 'profile' && (
          <div>
            {Object.keys(profile).length === 0 ? (
              <p className="text-slate-400 text-xs">No updated KYC profile fields in this stage. Check Documents or Ledger.</p>
            ) : (
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {Object.entries(profile).map(([k, v]) => (
                  <div key={k} className="rounded border border-slate-800 bg-slate-900/60 p-2.5">
                    <dt className="text-[11px] font-mono uppercase text-slate-400">{k.replace(/_/g, ' ')}</dt>
                    <dd className="mt-0.5 font-medium text-slate-100">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}

        {tab === 'documents' && (
          <div className="space-y-3">
            {documents.length === 0 ? (
              <p className="text-slate-400 text-xs">No new documentary filings attached to this stage.</p>
            ) : (
              documents.map((doc) => (
                <div key={doc.id} className="rounded border border-slate-800 bg-slate-900/70 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-300">{doc.title}</span>
                    <span className="font-mono text-[10px] text-slate-500">{doc.id}</span>
                  </div>
                  <p className="mt-1.5 text-slate-200 leading-relaxed">{doc.excerpt}</p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'transactions' && (
          <div className="overflow-x-auto">
            {transactions.length === 0 ? (
              <p className="text-slate-400 text-xs">No new ledger entries in this stage.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400 uppercase font-mono">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Direction</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">Counterparty</th>
                    <th className="py-2">Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-800/40">
                      <td className="py-2 pr-3 font-mono text-slate-300">{tx.date}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            tx.direction === 'INBOUND'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : tx.direction === 'OUTBOUND'
                              ? 'bg-red-500/15 text-red-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {tx.direction}
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono font-semibold text-slate-100">{tx.amount}</td>
                      <td className="py-2 pr-3 text-slate-200">{tx.counterparty}</td>
                      <td className="py-2 text-slate-400">{tx.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'watchlist' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Screen fictional name, alias, or jurisdiction..."
                className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {filteredWatchlist.map((w) => (
                <div key={w.id} className="rounded border border-red-900/40 bg-red-950/20 p-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-red-300 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {w.name}
                    </span>
                    <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[10px] text-red-200">
                      {w.list}
                    </span>
                  </div>
                  <div className="mt-1 text-slate-300">
                    Aliases: {w.aliases.join(', ')} · DOB: {w.dob} · Jurisdiction: {w.country}
                  </div>
                  <div className="mt-0.5 text-slate-400">{w.reason}</div>
                </div>
              ))}
              {filteredWatchlist.length === 0 && (
                <p className="text-xs text-slate-400">No watchlist hits for "{query}".</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

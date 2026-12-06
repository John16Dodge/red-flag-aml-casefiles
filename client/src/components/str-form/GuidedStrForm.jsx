import React from 'react';
import { FileWarning } from 'lucide-react';

/**
 * Guided Suspicious Transaction Report (STR) drafting form (FR-12).
 */
export function GuidedStrForm({ value, onChange }) {
  const draft = value || {
    subject: '',
    typology: 'structuring_layering',
    totalAmount: '',
    narrative: ''
  };

  function update(field, val) {
    onChange({ ...draft, [field]: val });
  }

  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-950/15 p-4 space-y-3">
      <div className="flex items-center gap-2 text-amber-300">
        <FileWarning className="h-4 w-4" />
        <h4 className="text-sm font-bold uppercase tracking-wide">Guided STR Filing Form</h4>
      </div>
      <p className="text-xs text-slate-300">
        Include factual details: subject(s), primary typology, monetary amounts, chronology, and specific red flags observed.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">Primary Subject / Entity</label>
          <input
            type="text"
            value={draft.subject}
            onChange={(e) => update('subject', e.target.value)}
            placeholder="e.g., Aurelia Meridian / Viktor Krol"
            className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">Primary Typology</label>
          <select
            value={draft.typology}
            onChange={(e) => update('typology', e.target.value)}
            className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            <option value="structuring_layering">Structuring & Layering</option>
            <option value="pep_corruption_insider">PEP Corruption & Insider Facilitation</option>
            <option value="syndicate_sanctions_laundering">Sanctions Evasion & Syndicate Laundering</option>
            <option value="tbml_over_invoicing">Trade-Based Money Laundering</option>
            <option value="community_reported">Other / Community Typology</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">Total Flagged Amount</label>
          <input
            type="text"
            value={draft.totalAmount}
            onChange={(e) => update('totalAmount', e.target.value)}
            placeholder="e.g., $142,000"
            className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
          Factual FIU Narrative (Who, What, When, How, Red Flags)
        </label>
        <textarea
          rows={4}
          value={draft.narrative}
          onChange={(e) => update('narrative', e.target.value)}
          placeholder="Summarize the suspicious pattern, linked counterparties, indicators (e.g. sub-$10,000 structuring, shared IMEI device, shell entities, sanctions hit, or internal override)..."
          className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
        />
      </div>
    </div>
  );
}

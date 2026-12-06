import React, { useState } from 'react';
import { ShieldAlert, Send, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../state/AuthContext.jsx';

export function CommunityPage({ onNavigate }) {
  const { token, isAuthenticated, profile, refreshProfile } = useAuth();
  const [form, setForm] = useState({
    title: '',
    customerType: '',
    transactionBehavior: '',
    redFlags: '',
    decisionTaken: 'escalate',
    explanation: '',
    difficulty: 'standard',
    crimeSteps: 2,
    showCredit: false
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [published, setPublished] = useState(null);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setPublished(null);
    setSubmitting(true);
    try {
      const res = await apiRequest('/community/scenarios', {
        method: 'POST',
        token,
        body: form
      });
      setPublished(res);
      setForm({
        title: '',
        customerType: '',
        transactionBehavior: '',
        redFlags: '',
        decisionTaken: 'escalate',
        explanation: '',
        difficulty: 'standard',
        crimeSteps: 2,
        showCredit: false
      });
      await refreshProfile();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-xl noir-folder rounded-xl p-6 text-center space-y-3">
        <h1 className="text-xl font-bold text-slate-100">Community Scenario Studio</h1>
        <p className="text-xs text-slate-300">
          Sign in to submit anonymised fictional AML scenarios directly to the playable case pool.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="rounded bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="noir-folder rounded-xl p-6 space-y-2">
        <h1 className="text-2xl font-bold text-slate-100">Submit a Community AML Scenario</h1>
        <p className="text-xs text-slate-300">
          Valid submissions publish directly as playable cases (`FR-18`) and can unlock Scenario Architect or Expert Crafter badges (`FR-15`).
        </p>
      </div>

      {/* Explicit PII Warning (FR-17) */}
      <div className="rounded-lg border border-red-500/50 bg-red-950/35 p-4 flex items-start gap-3 text-xs text-red-100">
        <ShieldAlert className="h-5 w-5 shrink-0 text-red-400" />
        <div>
          <strong className="uppercase">Strict Fictional Data Rule:</strong> Never enter real customer names, email addresses, phone numbers, SSNs, IBANs, or real account numbers. Automated scanners block personal data and script injection before publishing.
        </div>
      </div>

      {error && <div className="rounded border border-red-500/50 bg-red-950/40 p-3 text-xs text-red-200">{error}</div>}

      {published && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/25 p-4 text-xs text-emerald-100 space-y-2">
          <div className="font-bold flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-amber-400" />
            Published directly: {published.scenario.title}
          </div>
          {published.awarded_badges?.length > 0 && (
            <div>
              New badge(s) awarded: {published.awarded_badges.map((b) => b.badge?.name || b.badge_id).join(', ')}
            </div>
          )}
          <button
            type="button"
            onClick={() => onNavigate('campaign')}
            className="rounded bg-amber-500 px-3 py-1 font-bold text-slate-950"
          >
            View in Case Pool
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="noir-folder rounded-xl p-6 space-y-4 text-xs">
        <div>
          <label className="block font-semibold text-slate-200 mb-1">Scenario Title (Fictional)</label>
          <input
            type="text"
            required
            minLength={5}
            maxLength={80}
            value={form.title}
            onChange={(e) => update('title', e.target.value)}
            placeholder="e.g., Midnight Scrap Metal Factoring"
            className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-200 mb-1">1. Customer Type & Profile</label>
          <input
            type="text"
            required
            minLength={5}
            maxLength={160}
            value={form.customerType}
            onChange={(e) => update('customerType', e.target.value)}
            placeholder="e.g., Newly incorporated wholesale electronics reseller with 1 director"
            className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-200 mb-1">2. Transaction Behaviour Observed</label>
          <textarea
            rows={3}
            required
            minLength={15}
            maxLength={800}
            value={form.transactionBehavior}
            onChange={(e) => update('transactionBehavior', e.target.value)}
            placeholder="Describe fictional amounts, corridors, timing, or counterparties..."
            className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-200 mb-1">3. Red Flags Noticed</label>
          <textarea
            rows={2}
            required
            minLength={10}
            maxLength={500}
            value={form.redFlags}
            onChange={(e) => update('redFlags', e.target.value)}
            placeholder="e.g., Rapid pass-through wires, round amounts, mismatched industry"
            className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block font-semibold text-slate-200 mb-1">4. Expected Decision</label>
            <select
              value={form.decisionTaken}
              onChange={(e) => update('decisionTaken', e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
            >
              <option value="request_info">Request More Info</option>
              <option value="clear_alert">Clear Alert</option>
              <option value="escalate">Escalate for EDD</option>
              <option value="file_str">File STR</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-200 mb-1">Difficulty Tier</label>
            <select
              value={form.difficulty}
              onChange={(e) => update('difficulty', e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
            >
              <option value="beginner">Beginner</option>
              <option value="standard">Standard</option>
              <option value="advanced">Advanced</option>
              <option value="expert">Expert</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-200 mb-1">Crime Sequence Steps (1–5)</label>
            <input
              type="number"
              min={1}
              max={5}
              value={form.crimeSteps}
              onChange={(e) => update('crimeSteps', Number(e.target.value))}
              className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-200 mb-1">5. Debrief Explanation (shown after play)</label>
          <textarea
            rows={2}
            required
            minLength={15}
            maxLength={600}
            value={form.explanation}
            onChange={(e) => update('explanation', e.target.value)}
            placeholder="Explain why the decision is right and what clues matter..."
            className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
          />
        </div>

        <label className="flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            checked={form.showCredit}
            onChange={(e) => update('showCredit', e.target.checked)}
            className="accent-amber-500"
          />
          <span>Credit me by my display name ({profile?.display_name}) on this scenario (FR-20)</span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-2 rounded bg-amber-500 px-5 py-2.5 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{submitting ? 'Scanning & Publishing...' : 'Validate & Publish Scenario'}</span>
        </button>
      </form>
    </div>
  );
}

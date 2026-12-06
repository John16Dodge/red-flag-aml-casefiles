import React from 'react';
import { BookOpen, ArrowRight, ShieldCheck } from 'lucide-react';

const TOPICS = [
  {
    title: '1. Know Your Customer (KYC) & Onboarding',
    body: 'Before opening an account, a bank checks who the customer really is, what their business does, and what normal transactions should look like. Mismatches — like an 8-person gallery operating out of a virtual mailbox — are early red flags.'
  },
  {
    title: '2. Ultimate Beneficial Ownership (UBO)',
    body: 'Companies can own other companies. Analysts must look past corporate nominees and offshore trusts to find the real human beings (natural persons) who ultimately own or control the funds.'
  },
  {
    title: '3. Structuring (Smurfing)',
    body: 'Criminals often split large sums of dirty cash into smaller deposits just under mandatory reporting limits (such as multiple $9,500 deposits below a $10,000 threshold) across different branches or mules.'
  },
  {
    title: '4. Politically Exposed Persons (PEPs)',
    body: 'Senior public officials and their close associates carry higher corruption and bribery risk. Being a PEP is not a crime, but it requires Enhanced Due Diligence (EDD) to verify Source of Funds and Source of Wealth.'
  },
  {
    title: '5. Sanctions Screening & False Positives',
    body: 'Banks screen customers and wire counterparties against sanctions watchlists. When a name matches, always compare secondary identifiers (Date of Birth, nationality, passport) to separate true hits from harmless common-name false positives.'
  },
  {
    title: '6. Tipping Off & Filing an STR',
    body: 'A Suspicious Transaction Report (STR) notifies the Financial Intelligence Unit (FIU). Never warn or hint to a customer that they are being investigated or reported — "tipping off" is illegal and destroys investigations.'
  }
];

export function BasicsPage({ onNavigate }) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="noir-folder rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-mono uppercase">
              <BookOpen className="h-4 w-4" />
              <span>Beginner Compliance Field Manual</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-100">AML & KYC Basics</h1>
            <p className="text-sm text-slate-300">
              Plain-language training primer for new analysts. Fictional educational content only — not legal advice.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('quiz')}
            className="flex items-center gap-2 rounded bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            <span>Take Placement Quiz</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {TOPICS.map((t) => (
          <div key={t.title} className="noir-folder rounded-lg p-5 space-y-2">
            <h2 className="text-base font-bold text-amber-300 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              {t.title}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">{t.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

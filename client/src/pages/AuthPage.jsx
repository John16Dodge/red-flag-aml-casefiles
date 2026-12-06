import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  UserPlus,
  LogIn,
  KeyRound,
  Play,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  BookOpen,
  FileSearch,
  Activity,
  Fingerprint,
  Radio,
  CheckCircle2
} from 'lucide-react';
import { useAuth } from '../state/AuthContext.jsx';
import { isSupabaseConfigured } from '../api/client.js';

const THREAT_INTERCEPTS = [
  'INTERCEPT #402 · 14 cash deposits ($9,200–$9,750) detected across 6 branches — shared device IMEI',
  'OVERRIDE ALERT · Terminal #14 cleared high-risk VIP onboarding at 02:14 AM without UBO verification',
  'WATCHLIST PING · 94% fuzzy match on outbound $12.5M wire ("Victor Kroll" -> "Viktor Krol", Valdoria)',
  'SHELL LINK · Aurelia Meridian Holdings routed $1.9M through offshore trust controlled by PEP'
];

export function AuthPage({ onNavigate }) {
  const { register, login, resetPassword } = useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [interceptIdx, setInterceptIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setInterceptIdx((i) => (i + 1) % THREAT_INTERCEPTS.length);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (mode === 'register') {
        await register({ email, password, displayName });
        onNavigate('quiz');
      } else if (mode === 'login') {
        await login({ email, password });
        onNavigate('campaign');
      } else {
        const res = await resetPassword(email);
        setMessage(res.message || 'Check your inbox for password reset instructions.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function fillDemo(demoEmail, demoPass, label) {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
    setMessage(`${label} credentials loaded — click "Unlock Compliance Desk" below.`);
  }

  return (
    <div className="noir-backdrop -mx-4 -my-6 px-4 py-8 sm:py-12 min-h-[calc(100vh-110px)] flex items-center">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-8 lg:grid-cols-12 items-center">
        {/* Left Column: Threat Ambience & Guided Onboarding */}
        <div className="lg:col-span-7 space-y-6 animate-fade-up">
          <div className="inline-flex items-center gap-2 rounded-full border border-red-500/50 bg-red-950/50 px-3.5 py-1 text-[11px] font-mono uppercase tracking-widest text-red-200 animate-threat-pulse">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
            <span>Threat Level: Elevated · Vanguard Meridian Bank</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-50 leading-tight">
              Every Wire Leaves a{' '}
              <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-red-500 bg-clip-text text-transparent">
                Shadow.
              </span>
            </h1>
            <p className="max-w-xl text-sm sm:text-base text-slate-300 leading-relaxed">
              An internal laundering syndicate is moving millions beneath the radar. Review onboarding files, spot
              forged proofs, resist executive pressure, and file the STR before the final wire clears.
            </p>
          </div>

          {/* Live Threat Intercept Feed */}
          <div className="scanline-panel noir-glass rounded-xl p-5 max-w-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5 text-[11px] font-mono uppercase">
              <span className="flex items-center gap-1.5 text-red-400">
                <Radio className="h-3.5 w-3.5 animate-radar-blink" />
                Live Threat Intercept
              </span>
              <span className="flex items-center gap-1 text-emerald-400">
                <Fingerprint className="h-3.5 w-3.5" />
                Fictional Sandbox
              </span>
            </div>

            <div
              key={interceptIdx}
              className="animate-fade-up rounded-lg border border-red-500/35 bg-red-950/25 px-3 py-2.5 font-mono text-xs text-red-200"
            >
              {THREAT_INTERCEPTS[interceptIdx]}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-1 transition hover:-translate-y-0.5 hover:border-amber-500/40">
                <div className="flex items-center justify-between text-amber-400 font-mono text-[10px]">
                  <span>STAGE 01</span>
                  <FileSearch className="h-3.5 w-3.5" />
                </div>
                <div className="font-semibold text-slate-100">KYC & Forgeries</div>
                <div className="text-[11px] text-slate-400">Catch virtual mail drops & altered metadata.</div>
              </div>

              <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-3 space-y-1 transition hover:-translate-y-0.5 hover:border-red-500/60">
                <div className="flex items-center justify-between text-red-400 font-mono text-[10px]">
                  <span>STAGE 03</span>
                  <Activity className="h-3.5 w-3.5" />
                </div>
                <div className="font-semibold text-slate-100">Structuring Alerts</div>
                <div className="text-[11px] text-slate-400">Link 14 sub-$10k deposits to one IMEI hub.</div>
              </div>

              <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 space-y-1 transition hover:-translate-y-0.5 hover:border-amber-500/60">
                <div className="flex items-center justify-between text-amber-300 font-mono text-[10px]">
                  <span>STAGE 06</span>
                  <ShieldAlert className="h-3.5 w-3.5" />
                </div>
                <div className="font-semibold text-slate-100">Sanctions & STR</div>
                <div className="text-[11px] text-slate-400">Freeze illicit wires & expose the insider.</div>
              </div>
            </div>
          </div>

          {/* Beginner-friendly 3-step roadmap */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/80 px-2.5 py-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" /> 1. Quick 10-Q Quiz
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/80 px-2.5 py-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" /> 2. Adaptive Timer & Style
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/80 px-2.5 py-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" /> 3. 6-Level Investigation
            </span>
            <button
              type="button"
              onClick={() => onNavigate('basics')}
              className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 underline-offset-4 hover:underline ml-1"
            >
              <BookOpen className="h-3.5 w-3.5" />
              New to AML? Read AML Basics
            </button>
          </div>
        </div>

        {/* Right Column: Terminal Login Card */}
        <div className="lg:col-span-5 animate-fade-up" style={{ animationDelay: '90ms' }}>
          <div className="noir-glass rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/40 bg-gradient-to-br from-amber-500/20 to-red-500/15 text-amber-400">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-100">Analyst Terminal Sign-In</h2>
                <p className="text-[11px] text-slate-400">
                  Private & fictional: email, display name, and game progress only.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-1 text-xs">
              {[
                { id: 'login', label: 'Sign In' },
                { id: 'register', label: 'Register' },
                { id: 'reset', label: 'Reset' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setError('');
                    setMessage('');
                  }}
                  className={`rounded-lg py-2 font-semibold transition ${
                    mode === tab.id
                      ? 'bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {error && (
              <div className="animate-fade-up rounded-lg border border-red-500/50 bg-red-950/50 px-3 py-2.5 text-xs text-red-200">
                {error}
              </div>
            )}
            {message && (
              <div className="animate-fade-up rounded-lg border border-emerald-500/50 bg-emerald-950/50 px-3 py-2.5 text-xs text-emerald-200">
                {message}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <div className="animate-fade-up">
                  <label className="block text-xs font-medium text-slate-300 mb-1">Analyst Display Name</label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={40}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g., Detective Mira"
                      className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none transition"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Training / Work Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="analyst@example.com"
                    className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none transition"
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Password (8+ characters)</label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 pl-9 pr-9 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-300 active:scale-[0.99] disabled:opacity-50 transition"
              >
                {mode === 'register' && <UserPlus className="h-4 w-4" />}
                {mode === 'login' && <LogIn className="h-4 w-4" />}
                {mode === 'reset' && <KeyRound className="h-4 w-4" />}
                <span>
                  {busy
                    ? 'Establishing Encrypted Session...'
                    : mode === 'register'
                    ? 'Create Account & Start Quiz'
                    : mode === 'login'
                    ? 'Unlock Compliance Desk'
                    : 'Send Password Reset'}
                </span>
              </button>
            </form>

            {!isSupabaseConfigured && (
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400 space-y-2">
                <div className="font-mono uppercase text-[10px] text-slate-500">Local Demo Quick-Fill</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fillDemo('admin@demo.local', 'AdminPass123!', 'Admin Demo')}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:border-amber-500/60 transition"
                  >
                    Fill Admin Demo
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo('mod@demo.local', 'ModPass123!', 'Moderator Demo')}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:border-amber-500/60 transition"
                  >
                    Fill Moderator Demo
                  </button>
                </div>
              </div>
            )}

            <div className="border-t border-slate-800/80 pt-4">
              <button
                type="button"
                onClick={() => onNavigate('campaign')}
                className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:border-amber-500/50 hover:text-amber-200 transition"
              >
                <Play className="h-3.5 w-3.5 text-amber-400" />
                Try Level 1 in Guest Mode (No Account Needed)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

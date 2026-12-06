import React, { useEffect, useState } from 'react';
import { ClipboardCheck, Brain, BookOpen, ArrowRight, RotateCcw } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../state/AuthContext.jsx';

export function QuizAndProfilePage({ onNavigate }) {
  const { token, isAuthenticated, profile, refreshProfile, saveGuestState } = useAuth();
  const [tab, setTab] = useState('quiz');
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);

  const [psychQuestions, setPsychQuestions] = useState([]);
  const [psychResponses, setPsychResponses] = useState({});
  const [psychResult, setPsychResult] = useState(profile?.psych_profile?.archetype ? profile.psych_profile : null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [qRes, pRes] = await Promise.all([
          apiRequest('/quiz'),
          apiRequest('/psych-profile/questions')
        ]);
        setQuizQuestions(qRes.questions || []);
        setPsychQuestions(pRes.questions || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function submitQuiz(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/quiz/submit', {
        method: 'POST',
        token,
        body: { answers: quizAnswers }
      });
      setQuizResult(res);
      if (isAuthenticated) {
        await refreshProfile();
      } else {
        saveGuestState({ quiz_score: res.score, quiz_band: res.band });
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitPsych(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/psych-profile', {
        method: 'POST',
        token,
        body: { responses: psychResponses }
      });
      setPsychResult(res.psych_profile);
      if (isAuthenticated) {
        await refreshProfile();
      } else {
        saveGuestState({ psych_profile: res.psych_profile });
      }
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-400">Loading calibration instruments...</div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Calibration: Placement Quiz & Decision Profile</h1>
          <p className="text-xs text-slate-400">
            Your quiz sets case timer pacing; your decision profile shapes story twists and manager pressure.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('quiz')}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-semibold ${
              tab === 'quiz' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            1. Placement Quiz (10)
          </button>
          <button
            type="button"
            onClick={() => setTab('psych')}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-semibold ${
              tab === 'psych' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            2. Decision Profile
          </button>
        </div>
      </div>

      {error && <div className="rounded border border-red-500/50 bg-red-950/40 p-3 text-xs text-red-200">{error}</div>}

      {tab === 'quiz' && (
        <div className="space-y-5">
          {quizResult ? (
            <div className="noir-folder rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-mono uppercase text-amber-400">Placement Result</div>
                  <h2 className="text-xl font-bold text-slate-100">
                    Score: {quizResult.score} / {quizResult.total} ({quizResult.band.toUpperCase()} Band)
                  </h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Base Case Timer calibrated to <strong>{Math.round(quizResult.baseTimerSec / 60)} minutes</strong> per 5-stage case.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {quizResult.offerBasics && (
                    <button
                      type="button"
                      onClick={() => onNavigate('basics')}
                      className="flex items-center gap-1.5 rounded border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300"
                    >
                      <BookOpen className="h-4 w-4" />
                      Recommended: Read AML Basics First
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab('psych')}
                    className="flex items-center gap-1.5 rounded bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    Next: Decision Profile
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-800 pt-4">
                {quizResult.breakdown.map((b, idx) => (
                  <div
                    key={b.id}
                    className={`rounded border p-3 text-xs ${
                      b.is_correct
                        ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-100'
                        : 'border-red-500/30 bg-red-950/20 text-red-100'
                    }`}
                  >
                    <div className="font-semibold">
                      Q{idx + 1}. {b.prompt}
                    </div>
                    <div className="mt-1 text-slate-300">{b.explanation}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={submitQuiz} className="space-y-4">
              {quizQuestions.map((q, idx) => (
                <div key={q.id} className="noir-folder rounded-lg p-4 space-y-2.5">
                  <div className="text-sm font-semibold text-slate-100">
                    {idx + 1}. {q.prompt}
                  </div>
                  <div className="space-y-1.5">
                    {q.options.map((opt, optIdx) => (
                      <label
                        key={optIdx}
                        className={`flex items-start gap-2.5 rounded border p-2.5 text-xs cursor-pointer transition ${
                          quizAnswers[q.id] === optIdx
                            ? 'border-amber-500 bg-amber-500/15 text-amber-100'
                            : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          required
                          checked={quizAnswers[q.id] === optIdx}
                          onChange={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className="mt-0.5 accent-amber-500"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <button
                type="submit"
                className="w-full rounded bg-amber-500 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                Submit 10-Question Placement Quiz
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'psych' && (
        <div className="space-y-5">
          {psychResult?.archetype && (
            <div className="noir-folder rounded-xl p-5 border-amber-500/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono uppercase text-amber-400">Your Adaptive Analyst Style</div>
                  <h2 className="text-xl font-bold text-slate-100">{psychResult.archetype}</h2>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPsychResult(null)}
                    className="flex items-center gap-1 rounded border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retake Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('campaign')}
                    className="flex items-center gap-1.5 rounded bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    Enter Level 1
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-sm text-slate-300">{psychResult.summary}</p>
              <p className="text-[11px] text-slate-500">{psychResult.disclaimer}</p>
            </div>
          )}

          {!psychResult?.archetype && (
            <form onSubmit={submitPsych} className="space-y-4">
              <div className="rounded border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-300">
                <strong>Game Feature Notice:</strong> These workplace scenarios adapt case timers, manager pressure, and story twists. This is a game mechanic, not a clinical or psychological diagnosis.
              </div>
              {psychQuestions.map((q, idx) => (
                <div key={q.id} className="noir-folder rounded-lg p-4 space-y-2.5">
                  <div className="text-sm font-semibold text-slate-100">
                    Scenario {idx + 1}: {q.prompt}
                  </div>
                  <div className="space-y-1.5">
                    {q.options.map((opt, optIdx) => (
                      <label
                        key={optIdx}
                        className={`flex items-start gap-2.5 rounded border p-2.5 text-xs cursor-pointer transition ${
                          psychResponses[q.id] === optIdx
                            ? 'border-amber-500 bg-amber-500/15 text-amber-100'
                            : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          required
                          checked={psychResponses[q.id] === optIdx}
                          onChange={() => setPsychResponses((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className="mt-0.5 accent-amber-500"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <button
                type="submit"
                className="w-full rounded bg-amber-500 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                Save Decision Profile & Calibrate Cases
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

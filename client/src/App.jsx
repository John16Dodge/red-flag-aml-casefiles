import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './state/AuthContext.jsx';
import { apiRequest, setColdStartListener } from './api/client.js';
import { Navbar } from './components/Navbar.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { BasicsPage } from './pages/BasicsPage.jsx';
import { QuizAndProfilePage } from './pages/QuizAndProfilePage.jsx';
import { CampaignPage } from './pages/CampaignPage.jsx';
import { CasePlayPage } from './pages/CasePlayPage.jsx';
import { CommunityPage } from './pages/CommunityPage.jsx';
import { ProfileSharePage } from './pages/ProfileSharePage.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { ShareResultCard } from './components/share-card/ShareResultCard.jsx';

function PublicShareViewer({ shareParam, onBack }) {
  const [card, setCard] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const [userId, badgeId] = shareParam.split(':');
    apiRequest(`/share/${encodeURIComponent(userId)}/${encodeURIComponent(badgeId)}`)
      .then(setCard)
      .catch((err) => setError(err.message));
  }, [shareParam]);

  return (
    <div className="mx-auto max-w-md py-12 space-y-4">
      {error ? (
        <div className="noir-folder rounded-xl p-6 text-xs text-red-300">{error}</div>
      ) : card ? (
        <ShareResultCard
          displayName={card.display_name}
          badge={card.badge}
          level={card.level}
          shareEnabled
          shareUrl={window.location.href}
        />
      ) : (
        <div className="text-center text-xs text-slate-400">Loading shared achievement...</div>
      )}
      <button type="button" onClick={onBack} className="text-xs text-amber-400 hover:underline">
        Play Red Flag: AML Casefiles
      </button>
    </div>
  );
}

function AppShell() {
  const { loading, isAuthenticated } = useAuth();
  const [view, setView] = useState(null);
  const [activeCaseId, setActiveCaseId] = useState(null);
  const [guestPlay, setGuestPlay] = useState(false);
  const [coldStarting, setColdStarting] = useState(false);
  const [shareParam, setShareParam] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('share');
  });

  useEffect(() => {
    setColdStartListener(setColdStarting);
    apiRequest('/health').catch(() => {});
  }, []);

  // Land unauthenticated visitors on the Login page while keeping Guest/Basics one click away
  const resolvedView = view || (isAuthenticated ? 'campaign' : 'auth');

  if (shareParam) {
    return (
      <div className="min-h-screen bg-[#0b0e14] px-4">
        <PublicShareViewer
          shareParam={shareParam}
          onBack={() => {
            window.history.replaceState({}, '', '/');
            setShareParam(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100 flex flex-col">
      <Navbar
        activeView={resolvedView}
        coldStarting={coldStarting}
        onNavigate={(next) => {
          setActiveCaseId(null);
          setGuestPlay(false);
          setView(next);
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {loading ? (
          <div className="py-16 text-center text-sm text-slate-400">Initializing analyst session...</div>
        ) : resolvedView === 'play' ? (
          <CasePlayPage
            caseId={activeCaseId}
            guestMode={guestPlay}
            onExit={() => {
              setActiveCaseId(null);
              setGuestPlay(false);
              setView('campaign');
            }}
          />
        ) : resolvedView === 'auth' ? (
          <AuthPage onNavigate={setView} />
        ) : resolvedView === 'basics' ? (
          <BasicsPage onNavigate={setView} />
        ) : resolvedView === 'quiz' ? (
          <QuizAndProfilePage onNavigate={setView} />
        ) : resolvedView === 'community' ? (
          <CommunityPage onNavigate={setView} />
        ) : resolvedView === 'profile' ? (
          <ProfileSharePage onNavigate={setView} />
        ) : resolvedView === 'admin' ? (
          <AdminPage />
        ) : (
          <CampaignPage
            onNavigate={setView}
            onStartCase={(id) => {
              setGuestPlay(false);
              setActiveCaseId(id);
              setView('play');
            }}
            onStartGuestLevel1={() => {
              setActiveCaseId(null);
              setGuestPlay(true);
              setView('play');
            }}
          />
        )}
      </main>

      <footer className="border-t border-slate-900 py-4 text-center text-[11px] text-slate-500 px-4">
        Red Flag: AML Casefiles · Fictional compliance training simulation only — not legal or regulatory advice.
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

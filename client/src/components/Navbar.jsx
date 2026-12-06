import React, { useState } from 'react';
import {
  ShieldAlert,
  BookOpen,
  Compass,
  Users,
  Award,
  Settings,
  Volume2,
  VolumeX,
  LogOut,
  LogIn
} from 'lucide-react';
import { useAuth } from '../state/AuthContext.jsx';
import { soundEngine } from '../audio/soundEngine.js';

export function Navbar({ activeView, onNavigate, coldStarting }) {
  const { isAuthenticated, profile, logout } = useAuth();
  const [muted, setMuted] = useState(soundEngine.muted);
  const [volume, setVolume] = useState(soundEngine.volume);

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  }

  function handleVolume(e) {
    const v = Number(e.target.value);
    setVolume(v);
    soundEngine.setVolume(v);
    if (v > 0 && muted) {
      setMuted(false);
      soundEngine.setMuted(false);
    }
  }

  const navItems = [
    { id: 'campaign', label: 'Casefiles', icon: Compass },
    { id: 'basics', label: 'AML Basics', icon: BookOpen },
    { id: 'quiz', label: 'Quiz & Profile', icon: ShieldAlert },
    { id: 'community', label: 'Community', icon: Users },
    { id: 'profile', label: 'Badges & Privacy', icon: Award }
  ];

  if (profile && ['moderator', 'administrator'].includes(profile.role)) {
    navItems.push({ id: 'admin', label: 'Mod / Admin', icon: Settings });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#0d111a]/95 backdrop-blur">
      {coldStarting && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-1.5 text-center text-xs text-amber-200 animate-pulse">
          Waking up free-tier compliance server — establishing secure session...
        </div>
      )}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => onNavigate('campaign')}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded border border-red-500/40 bg-red-950/50 text-red-400">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <div className="text-sm font-bold tracking-wider text-slate-100 uppercase">
              Red Flag: AML Casefiles
            </div>
            <div className="text-[11px] text-slate-400">Vanguard Meridian Compliance Training</div>
          </div>
        </button>

        <nav className="flex flex-wrap items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          {/* Audio controls (SP-19) */}
          <div className="flex items-center gap-1.5 rounded border border-slate-800 bg-slate-900/70 px-2 py-1">
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Unmute noir audio' : 'Mute noir audio'}
              className="text-slate-300 hover:text-amber-300"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-500" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
            </button>
            <input
              type="range"
              min="0"
              max="0.6"
              step="0.05"
              value={muted ? 0 : volume}
              onChange={handleVolume}
              aria-label="Audio volume"
              className="w-14 accent-amber-500"
            />
          </div>

          {isAuthenticated ? (
            <div className="flex items-center gap-2 text-xs">
              <div className="hidden sm:block text-right">
                <div className="font-semibold text-slate-200">{profile.display_name}</div>
                <div className="text-[11px] text-amber-400">
                  Lvl {profile.current_level} · {profile.total_points} pts · {profile.free_hints_remaining} free hints
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  onNavigate('auth');
                }}
                className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-slate-300 hover:border-red-500/50 hover:text-red-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="flex items-center gap-1.5 rounded bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In / Register</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

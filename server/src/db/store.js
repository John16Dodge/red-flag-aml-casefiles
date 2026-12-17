import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_PATH = path.resolve(__dirname, '../../../supabase/seed/seed_data.json');

export function loadSeedData() {
  const raw = fs.readFileSync(SEED_PATH, 'utf8');
  return JSON.parse(raw);
}

/**
 * In-memory repository initialized from seed_data.json for local development & automated tests.
 */
class MemoryStore {
  constructor() {
    this.mode = 'memory';
    this.seed = loadSeedData();
    this.usersByToken = new Map();
    this.usersByEmail = new Map();
    this.profiles = new Map();
    this.levels = (this.seed.levels || []).map((lvl, idx) => ({
      id: `level-${lvl.level_number}`,
      ...lvl,
      is_published: true,
      sort_order: idx + 1
    }));
    this.cases = (this.seed.cases || []).map((c) => ({
      ...c,
      level_id: c.level_number ? `level-${c.level_number}` : null,
      author_id: null,
      credit_display_name: null,
      show_credit: false,
      is_active: true,
      is_hidden: false,
      report_count: 0,
      created_at: new Date().toISOString()
    }));
    this.attempts = new Map();
    this.badges = this.seed.badges || [];
    this.userBadges = [];
    this.reports = [];
    this.usageEvents = [];
    this.quizQuestions = this.seed.quiz_questions || [];
    this.psychQuestions = this.seed.psych_questions || [];
    this.watchlist = this.seed.watchlist || [];

    // Pre-seed a demo admin and player for local zero-config exploration
    this.#seedDemoAccount('admin@demo.local', 'AdminPass123!', 'Chief Compliance Admin', 'administrator');
    this.#seedDemoAccount('mod@demo.local', 'ModPass123!', 'Senior Moderator', 'moderator');
  }

  #seedDemoAccount(email, password, displayName, role) {
    const id = crypto.randomUUID();
    const passwordHash = crypto.createHash('sha256').update(password).digest('hex');
    this.usersByEmail.set(email.toLowerCase(), { id, email: email.toLowerCase(), passwordHash });
    this.profiles.set(id, {
      id,
      display_name: displayName,
      role,
      quiz_score: null,
      quiz_band: null,
      psych_profile: {},
      adaptive_state: {
        caution_bias: 0,
        authority_deference: 0,
        speed_bias: 0,
        recent_accuracy: [],
        missed_red_flags_total: 0,
        wrongful_escalations_total: 0
      },
      current_level: 1,
      total_points: 0,
      free_hints_remaining: 5,
      share_enabled: false,
      created_at: new Date().toISOString()
    });
  }

  async registerLocalUser({ email, password, displayName }) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized || !password || password.length < 8) {
      throw new Error('Valid email and password (8+ chars) are required.');
    }
    if (this.usersByEmail.has(normalized)) {
      throw new Error('An account with that email already exists.');
    }
    const id = crypto.randomUUID();
    const passwordHash = crypto.createHash('sha256').update(password).digest('hex');
    this.usersByEmail.set(normalized, { id, email: normalized, passwordHash });
    const profile = {
      id,
      display_name: displayName || 'Analyst',
      role: 'player',
      quiz_score: null,
      quiz_band: null,
      psych_profile: {},
      adaptive_state: {
        caution_bias: 0,
        authority_deference: 0,
        speed_bias: 0,
        recent_accuracy: [],
        missed_red_flags_total: 0,
        wrongful_escalations_total: 0
      },
      current_level: 1,
      total_points: 0,
      free_hints_remaining: 5,
      share_enabled: false,
      created_at: new Date().toISOString()
    };
    this.profiles.set(id, profile);
    const token = `demo_${crypto.randomUUID()}`;
    this.usersByToken.set(token, { id, email: normalized });
    return { token, user: { id, email: normalized }, profile };
  }

  async loginLocalUser({ email, password }) {
    const normalized = String(email || '').trim().toLowerCase();
    const record = this.usersByEmail.get(normalized);
    const hash = crypto.createHash('sha256').update(String(password || '')).digest('hex');
    if (!record || record.passwordHash !== hash) {
      throw new Error('Invalid email or password.');
    }
    const token = `demo_${crypto.randomUUID()}`;
    this.usersByToken.set(token, { id: record.id, email: record.email });
    return { token, user: { id: record.id, email: record.email }, profile: this.profiles.get(record.id) };
  }

  async getUserFromToken(token) {
    return this.usersByToken.get(token) || null;
  }

  async getProfile(userId) {
    return this.profiles.get(userId) || null;
  }

  async updateProfile(userId, patch) {
    const current = this.profiles.get(userId);
    if (!current) return null;
    const updated = { ...current, ...patch, updated_at: new Date().toISOString() };
    this.profiles.set(userId, updated);
    return updated;
  }

  async deleteAccount(userId) {
    const profile = this.profiles.get(userId);
    if (!profile) return false;
    for (const [email, rec] of this.usersByEmail.entries()) {
      if (rec.id === userId) this.usersByEmail.delete(email);
    }
    for (const [token, rec] of this.usersByToken.entries()) {
      if (rec.id === userId) this.usersByToken.delete(token);
    }
    for (const [attemptId, att] of this.attempts.entries()) {
      if (att.user_id === userId) this.attempts.delete(attemptId);
    }
    this.userBadges = this.userBadges.filter((ub) => ub.user_id !== userId);
    this.reports = this.reports.filter((r) => r.reporter_id !== userId);
    // Anonymize published community scenarios authored by deleted user (NFR-10)
    this.cases = this.cases.map((c) =>
      c.author_id === userId ? { ...c, author_id: null, credit_display_name: 'Anonymous Analyst' } : c
    );
    this.profiles.delete(userId);
    return true;
  }

  async listProfiles() {
    return [...this.profiles.values()];
  }

  async getLevels(includeUnpublished = false) {
    return this.levels
      .filter((l) => includeUnpublished || l.is_published)
      .sort((a, b) => a.level_number - b.level_number);
  }

  async upsertLevel(levelInput) {
    const existingIdx = this.levels.findIndex((l) => l.id === levelInput.id || l.level_number === levelInput.level_number);
    if (existingIdx >= 0) {
      this.levels[existingIdx] = { ...this.levels[existingIdx], ...levelInput };
      return this.levels[existingIdx];
    }
    const created = {
      id: levelInput.id || `level-${levelInput.level_number}`,
      is_published: true,
      sort_order: levelInput.level_number,
      ...levelInput
    };
    this.levels.push(created);
    return created;
  }

  async listCases({ includeHidden = false, includeInactive = false } = {}) {
    return this.cases.filter(
      (c) => (includeHidden || !c.is_hidden) && (includeInactive || c.is_active)
    );
  }

  async getCaseById(caseId) {
    return this.cases.find((c) => c.id === caseId) || null;
  }

  async createCase(caseRecord) {
    const created = {
      id: caseRecord.id || `case-${crypto.randomUUID().slice(0, 8)}`,
      is_active: true,
      is_hidden: false,
      report_count: 0,
      created_at: new Date().toISOString(),
      ...caseRecord
    };
    this.cases.push(created);
    return created;
  }

  async updateCase(caseId, patch) {
    const idx = this.cases.findIndex((c) => c.id === caseId);
    if (idx < 0) return null;
    this.cases[idx] = { ...this.cases[idx], ...patch, updated_at: new Date().toISOString() };
    return this.cases[idx];
  }

  async listAttemptsForUser(userId, caseId = null) {
    return [...this.attempts.values()].filter(
      (a) => a.user_id === userId && (!caseId || a.case_id === caseId)
    );
  }

  async getAttemptById(attemptId) {
    return this.attempts.get(attemptId) || null;
  }

  async createAttempt(attemptInput) {
    const created = {
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      ...attemptInput
    };
    this.attempts.set(created.id, created);
    return created;
  }

  async updateAttempt(attemptId, patch) {
    const current = this.attempts.get(attemptId);
    if (!current) return null;
    const updated = { ...current, ...patch };
    this.attempts.set(attemptId, updated);
    return updated;
  }

  async getBadges() {
    return this.badges;
  }

  async getUserBadges(userId) {
    return this.userBadges
      .filter((ub) => ub.user_id === userId)
      .map((ub) => ({
        ...ub,
        badge: this.badges.find((b) => b.id === ub.badge_id) || null
      }));
  }

  async awardBadge(userId, badgeId, caseId = null) {
    const exists = this.userBadges.some((ub) => ub.user_id === userId && ub.badge_id === badgeId);
    if (exists) return null;
    const badge = this.badges.find((b) => b.id === badgeId);
    if (!badge) return null;
    const record = {
      id: crypto.randomUUID(),
      user_id: userId,
      badge_id: badgeId,
      case_id: caseId,
      awarded_at: new Date().toISOString()
    };
    this.userBadges.push(record);
    return { ...record, badge };
  }

  async addScenarioReport({ caseId, reporterId, reason, hideThreshold }) {
    const dup = this.reports.some((r) => r.case_id === caseId && r.reporter_id === reporterId);
    if (dup) {
      throw new Error('You have already reported this scenario.');
    }
    const targetCase = await this.getCaseById(caseId);
    if (!targetCase) throw new Error('Scenario not found.');
    const report = {
      id: crypto.randomUUID(),
      case_id: caseId,
      reporter_id: reporterId,
      reason,
      status: 'open',
      created_at: new Date().toISOString()
    };
    this.reports.push(report);
    const newCount = (targetCase.report_count || 0) + 1;
    const shouldHide = newCount >= hideThreshold;
    await this.updateCase(caseId, {
      report_count: newCount,
      is_hidden: targetCase.is_hidden || shouldHide
    });
    return { report, reportCount: newCount, autoHidden: shouldHide };
  }

  async listFlaggedScenarios() {
    return this.cases
      .filter((c) => c.report_count > 0 || c.is_hidden)
      .map((c) => ({
        ...c,
        reports: this.reports.filter((r) => r.case_id === c.id)
      }));
  }

  async resolveScenarioReports(caseId, status) {
    this.reports = this.reports.map((r) => (r.case_id === caseId ? { ...r, status } : r));
  }

  async getQuizQuestions() {
    return this.quizQuestions;
  }

  async getPsychQuestions() {
    return this.psychQuestions;
  }

  async getWatchlist() {
    return this.watchlist;
  }

  async logEvent(userId, eventType, metadata = {}) {
    this.usageEvents.push({
      id: crypto.randomUUID(),
      user_id: userId || null,
      event_type: eventType,
      metadata,
      created_at: new Date().toISOString()
    });
  }

  async getUsageStats() {
    const attempts = [...this.attempts.values()];
    const completed = attempts.filter((a) => a.status === 'completed');
    const avgScore =
      completed.length > 0
        ? Math.round(completed.reduce((sum, a) => sum + (a.score_pct || 0), 0) / completed.length)
        : 0;
    return {
      total_users: this.profiles.size,
      total_cases: this.cases.length,
      community_cases: this.cases.filter((c) => c.source === 'community').length,
      hidden_cases: this.cases.filter((c) => c.is_hidden).length,
      total_attempts: attempts.length,
      completed_attempts: completed.length,
      average_score_pct: avgScore,
      open_reports: this.reports.filter((r) => r.status === 'open').length
    };
  }

  async exportBackup() {
    return {
      exported_at: new Date().toISOString(),
      levels: this.levels,
      cases: this.cases,
      badges: this.badges,
      quiz_questions: this.quizQuestions
    };
  }
}

/**
 * Supabase PostgreSQL repository for production deployment on Render + Supabase.
 */
class SupabaseStore {
  constructor() {
    this.mode = 'supabase';
    this.seed = loadSeedData();
    this.client = createClient(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
  }

  async registerSupabaseUser({ email, password, displayName }) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized || !password || password.length < 8) {
      throw new Error('Valid email and password (8+ characters) are required.');
    }
    const { data, error } = await this.client.auth.admin.createUser({
      email: normalized,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName || 'Analyst' }
    });
    if (error) throw new Error(error.message);
    return { user: data.user };
  }

  async getUserFromToken(token) {
    const { data, error } = await this.client.auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user;
  }

  async getProfile(userId) {
    const { data } = await this.client.from('profiles').select('*').eq('id', userId).single();
    return data || null;
  }

  async updateProfile(userId, patch) {
    const { data, error } = await this.client
      .from('profiles')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async deleteAccount(userId) {
    await this.client
      .from('cases')
      .update({ author_id: null, credit_display_name: 'Anonymous Analyst' })
      .eq('author_id', userId);
    const { error } = await this.client.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return true;
  }

  async listProfiles() {
    const { data, error } = await this.client
      .from('profiles')
      .select('id, display_name, role, current_level, total_points, created_at')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  }

  async getLevels(includeUnpublished = false) {
    let q = this.client.from('levels').select('*').order('level_number', { ascending: true });
    if (!includeUnpublished) q = q.eq('is_published', true);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data || [];
  }

  async upsertLevel(levelInput) {
    const { data, error } = await this.client
      .from('levels')
      .upsert(levelInput, { onConflict: 'level_number' })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async listCases({ includeHidden = false, includeInactive = false } = {}) {
    let q = this.client.from('cases').select('*').order('created_at', { ascending: true });
    if (!includeHidden) q = q.eq('is_hidden', false);
    if (!includeInactive) q = q.eq('is_active', true);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data || [];
  }

  async getCaseById(caseId) {
    const { data } = await this.client.from('cases').select('*').eq('id', caseId).single();
    return data || null;
  }

  async createCase(caseRecord) {
    const { data, error } = await this.client.from('cases').insert(caseRecord).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async updateCase(caseId, patch) {
    const { data, error } = await this.client
      .from('cases')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', caseId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async listAttemptsForUser(userId, caseId = null) {
    let q = this.client.from('case_attempts').select('*').eq('user_id', userId);
    if (caseId) q = q.eq('case_id', caseId);
    const { data, error } = await q.order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return data || [];
  }

  async getAttemptById(attemptId) {
    const { data } = await this.client.from('case_attempts').select('*').eq('id', attemptId).single();
    return data || null;
  }

  async createAttempt(attemptInput) {
    const { data, error } = await this.client.from('case_attempts').insert(attemptInput).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async updateAttempt(attemptId, patch) {
    const { data, error } = await this.client
      .from('case_attempts')
      .update(patch)
      .eq('id', attemptId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async getBadges() {
    const { data } = await this.client.from('badges').select('*');
    return data?.length ? data : this.seed.badges;
  }

  async getUserBadges(userId) {
    const { data, error } = await this.client
      .from('user_badges')
      .select('*, badge:badges(*)')
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async awardBadge(userId, badgeId, caseId = null) {
    const { data } = await this.client
      .from('user_badges')
      .upsert({ user_id: userId, badge_id: badgeId, case_id: caseId }, { onConflict: 'user_id,badge_id', ignoreDuplicates: true })
      .select('*, badge:badges(*)')
      .single();
    return data || null;
  }

  async addScenarioReport({ caseId, reporterId, reason, hideThreshold }) {
    const { error: insertErr } = await this.client
      .from('scenario_reports')
      .insert({ case_id: caseId, reporter_id: reporterId, reason });
    if (insertErr) {
      if (insertErr.code === '23505') throw new Error('You have already reported this scenario.');
      throw new Error(insertErr.message);
    }
    const targetCase = await this.getCaseById(caseId);
    if (!targetCase) throw new Error('Scenario not found.');
    const newCount = (targetCase.report_count || 0) + 1;
    const shouldHide = newCount >= hideThreshold;
    await this.updateCase(caseId, {
      report_count: newCount,
      is_hidden: targetCase.is_hidden || shouldHide
    });
    return { reportCount: newCount, autoHidden: shouldHide };
  }

  async listFlaggedScenarios() {
    const { data: cases } = await this.client
      .from('cases')
      .select('*')
      .or('is_hidden.eq.true,report_count.gt.0');
    const ids = (cases || []).map((c) => c.id);
    let reports = [];
    if (ids.length > 0) {
      const { data } = await this.client.from('scenario_reports').select('*').in('case_id', ids);
      reports = data || [];
    }
    return (cases || []).map((c) => ({
      ...c,
      reports: reports.filter((r) => r.case_id === c.id)
    }));
  }

  async resolveScenarioReports(caseId, status) {
    await this.client.from('scenario_reports').update({ status }).eq('case_id', caseId);
  }

  async getQuizQuestions() {
    const { data } = await this.client.from('quiz_questions').select('*').eq('is_active', true).order('sort_order');
    return data?.length ? data : this.seed.quiz_questions;
  }

  async getPsychQuestions() {
    return this.seed.psych_questions;
  }

  async getWatchlist() {
    return this.seed.watchlist;
  }

  async logEvent(userId, eventType, metadata = {}) {
    await this.client.from('usage_events').insert({ user_id: userId, event_type: eventType, metadata });
  }

  async getUsageStats() {
    const [{ count: totalUsers }, { data: cases }, { data: attempts }, { count: openReports }] = await Promise.all([
      this.client.from('profiles').select('*', { count: 'exact', head: true }),
      this.client.from('cases').select('source, is_hidden'),
      this.client.from('case_attempts').select('status, score_pct'),
      this.client.from('scenario_reports').select('*', { count: 'exact', head: true }).eq('status', 'open')
    ]);
    const completed = (attempts || []).filter((a) => a.status === 'completed');
    const avgScore =
      completed.length > 0
        ? Math.round(completed.reduce((s, a) => s + (a.score_pct || 0), 0) / completed.length)
        : 0;
    return {
      total_users: totalUsers || 0,
      total_cases: (cases || []).length,
      community_cases: (cases || []).filter((c) => c.source === 'community').length,
      hidden_cases: (cases || []).filter((c) => c.is_hidden).length,
      total_attempts: (attempts || []).length,
      completed_attempts: completed.length,
      average_score_pct: avgScore,
      open_reports: openReports || 0
    };
  }

  async exportBackup() {
    const [levels, cases, badges, quiz] = await Promise.all([
      this.getLevels(true),
      this.listCases({ includeHidden: true, includeInactive: true }),
      this.getBadges(),
      this.getQuizQuestions()
    ]);
    return { exported_at: new Date().toISOString(), levels, cases, badges, quiz_questions: quiz };
  }
}

export function createStore(forceMemory = false) {
  return !forceMemory && env.useSupabase ? new SupabaseStore() : new MemoryStore();
}

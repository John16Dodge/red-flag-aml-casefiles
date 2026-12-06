import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { loadSeedData } from './store.js';

/**
 * Idempotent seed script for Supabase PostgreSQL.
 * Usage: npm run seed --workspace=server
 */
async function main() {
  if (!env.useSupabase) {
    console.log('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set. MemoryStore loads seed_data.json automatically.');
    return;
  }

  const supabase = createClient(env.supabaseUrl, env.supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const seed = loadSeedData();

  // 1. Seed badges
  const { error: badgeErr } = await supabase.from('badges').upsert(seed.badges, { onConflict: 'id' });
  if (badgeErr) throw badgeErr;

  // 2. Seed quiz questions
  const quizRows = seed.quiz_questions.map((q, idx) => ({ ...q, sort_order: idx + 1, is_active: true }));
  const { error: quizErr } = await supabase.from('quiz_questions').upsert(quizRows, { onConflict: 'id' });
  if (quizErr) throw quizErr;

  // 3. Seed levels
  const levelRows = seed.levels.map((l, idx) => ({ ...l, is_published: true, sort_order: idx + 1 }));
  const { data: levels, error: lvlErr } = await supabase
    .from('levels')
    .upsert(levelRows, { onConflict: 'level_number' })
    .select();
  if (lvlErr) throw lvlErr;

  const levelIdByNum = new Map((levels || []).map((l) => [l.level_number, l.id]));

  // 4. Seed official cases
  for (const c of seed.cases) {
    const levelId = levelIdByNum.get(c.level_number) || null;
    const { data: existing } = await supabase
      .from('cases')
      .select('id')
      .eq('title', c.title)
      .eq('source', 'official')
      .maybeSingle();

    const payload = {
      level_id: levelId,
      source: c.source,
      title: c.title,
      summary: c.summary,
      difficulty: c.difficulty,
      complexity_score: c.complexity_score,
      is_active: true,
      is_hidden: false,
      case_payload: c.case_payload
    };

    if (existing?.id) {
      await supabase.from('cases').update(payload).eq('id', existing.id);
    } else {
      await supabase.from('cases').insert(payload);
    }
  }

  console.log('Seeded badges, quiz_questions, levels, and official cases into Supabase.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

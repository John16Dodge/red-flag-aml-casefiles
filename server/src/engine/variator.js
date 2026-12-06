/**
 * Procedural case variation engine (SP-30).
 * Uses a deterministic seed per attempt so names, amounts, dates, and clue/option ordering
 * vary across playthroughs while remaining reproducible for server-side scoring.
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithRng(items, rng) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickVariables(variationPools = {}, seed) {
  const rng = mulberry32(seed);
  const vars = {};
  for (const [key, choices] of Object.entries(variationPools)) {
    if (Array.isArray(choices) && choices.length > 0) {
      const idx = Math.floor(rng() * choices.length);
      vars[key] = choices[idx];
    }
  }
  return vars;
}

export function interpolateObject(value, vars) {
  if (typeof value === 'string') {
    return value.replace(/\{\{(\w+)\}\}/g, (_, key) =>
      Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : `{{${key}}}`
    );
  }
  if (Array.isArray(value)) {
    return value.map((item) => interpolateObject(item, vars));
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = interpolateObject(v, vars);
    }
    return out;
  }
  return value;
}

/**
 * Produces a seeded, varied instance of a case_payload for one playthrough.
 */
export function instantiateCasePayload(casePayload, seed) {
  const vars = pickVariables(casePayload?.variation_pools || {}, seed);
  const interpolated = interpolateObject(casePayload, vars);
  const rng = mulberry32(seed ^ 0x9e3779b9);

  const stages = (interpolated.stages || []).map((stage) => ({
    ...stage,
    options: shuffleWithRng(stage.options || [], rng)
  }));

  return {
    ...interpolated,
    selected_vars: vars,
    stages
  };
}

/**
 * Input sanitization (NFR-7) and PII detection (FR-17) for player-submitted scenarios.
 */

const PII_PATTERNS = [
  {
    type: 'email',
    label: 'Email address',
    regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
  },
  {
    type: 'phone',
    label: 'Phone number',
    regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g
  },
  {
    type: 'ssn',
    label: 'National ID / SSN-like pattern',
    regex: /\b\d{3}-\d{2}-\d{4}\b/g
  },
  {
    type: 'iban',
    label: 'IBAN-like bank identifier',
    regex: /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g
  },
  {
    type: 'card_or_account',
    label: 'Long bank account or payment card number (10+ digits)',
    regex: /\b(?:\d[\s-]?){10,19}\b/g
  }
];

/**
 * Strips HTML tags, script blocks, and inline JS handlers to block script injection (NFR-7).
 */
export function stripHtmlAndScripts(input) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/on\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Scans free-text scenario fields for personal or real financial identifiers (FR-17).
 */
export function scanForPII(fields) {
  const findings = [];
  for (const [fieldName, rawValue] of Object.entries(fields)) {
    if (typeof rawValue !== 'string' || !rawValue.trim()) continue;
    for (const rule of PII_PATTERNS) {
      rule.regex.lastIndex = 0;
      if (rule.regex.test(rawValue)) {
        findings.push({
          field: fieldName,
          type: rule.type,
          message: `${rule.label} detected in "${fieldName}". Use fictional placeholders instead.`
        });
      }
    }
  }
  return {
    hasPII: findings.length > 0,
    findings
  };
}

/**
 * Validates, sanitizes, and PII-checks a guided community scenario submission (FR-16..FR-18, NFR-7).
 */
export function validateAndSanitizeScenario(raw) {
  const title = stripHtmlAndScripts(raw?.title || '');
  const customerType = stripHtmlAndScripts(raw?.customerType || '');
  const transactionBehavior = stripHtmlAndScripts(raw?.transactionBehavior || '');
  const redFlagsText = stripHtmlAndScripts(raw?.redFlags || '');
  const decisionTaken = raw?.decisionTaken;
  const narrativeExplanation = stripHtmlAndScripts(raw?.explanation || '');
  const difficulty = ['beginner', 'standard', 'advanced', 'expert'].includes(raw?.difficulty)
    ? raw.difficulty
    : 'standard';
  const showCredit = Boolean(raw?.showCredit);
  const crimeSteps = Number(raw?.crimeSteps || 1);

  const errors = [];
  if (title.length < 5 || title.length > 80) errors.push('Title must be between 5 and 80 characters.');
  if (customerType.length < 5 || customerType.length > 160) errors.push('Customer type must be between 5 and 160 characters.');
  if (transactionBehavior.length < 15 || transactionBehavior.length > 800) errors.push('Transaction behaviour must be 15 to 800 characters.');
  if (redFlagsText.length < 10 || redFlagsText.length > 500) errors.push('Red flags description must be 10 to 500 characters.');
  if (!['request_info', 'clear_alert', 'escalate', 'file_str'].includes(decisionTaken)) {
    errors.push('Decision taken must be one of: request_info, clear_alert, escalate, file_str.');
  }
  if (narrativeExplanation.length < 15 || narrativeExplanation.length > 600) {
    errors.push('Reasoning / explanation must be 15 to 600 characters.');
  }

  const piiCheck = scanForPII({
    title,
    customerType,
    transactionBehavior,
    redFlags: redFlagsText,
    explanation: narrativeExplanation
  });

  if (piiCheck.hasPII) {
    errors.push(...piiCheck.findings.map((f) => f.message));
  }

  return {
    valid: errors.length === 0,
    errors,
    piiBlocked: piiCheck.hasPII,
    sanitized: {
      title,
      customerType,
      transactionBehavior,
      redFlags: redFlagsText,
      decisionTaken,
      explanation: narrativeExplanation,
      difficulty,
      showCredit,
      crimeSteps: Math.min(Math.max(crimeSteps, 1), 5)
    }
  };
}

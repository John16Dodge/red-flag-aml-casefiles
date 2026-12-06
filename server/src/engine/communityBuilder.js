/**
 * Converts a guided community scenario submission into a playable case_payload (FR-15, FR-16, FR-18, SP-32).
 */

export function buildCommunityCasePayload(sanitized, authorDisplayName) {
  const {
    title,
    customerType,
    transactionBehavior,
    redFlags,
    decisionTaken,
    explanation,
    difficulty,
    showCredit,
    crimeSteps
  } = sanitized;

  const actionLabels = {
    request_info: 'Request additional KYC / source-of-funds documentation',
    clear_alert: 'Clear the alert as benign / consistent with profile',
    escalate: 'Hold funds and escalate for Enhanced Due Diligence (EDD)',
    file_str: 'File a Suspicious Transaction Report (STR)'
  };

  const allActions = ['request_info', 'clear_alert', 'escalate', 'file_str'];

  const stage1Options = allActions.map((act) => ({
    id: `comm-s1-${act}`,
    action: act,
    label: actionLabels[act],
    points: act === decisionTaken ? 50 : act === 'clear_alert' && decisionTaken !== 'clear_alert' ? -20 : -10,
    is_correct: act === decisionTaken,
    wrongful_escalation: decisionTaken === 'clear_alert' && (act === 'escalate' || act === 'file_str'),
    missed_clue: act !== decisionTaken ? 'comm-rf-1' : undefined,
    consequence:
      act === decisionTaken
        ? 'Your analytical judgment aligns with the case dossier.'
        : 'The transaction lifecycle shifts unexpectedly after your decision.',
    explanation:
      act === decisionTaken
        ? explanation
        : `Community author recommendation: ${actionLabels[decisionTaken]}. ${explanation}`
  }));

  const stages = [
    {
      stage_id: 'comm-s1',
      title: `Community Case: ${title}`,
      narrative: showCredit
        ? `Submitted by ${authorDisplayName}. Review the customer profile, transaction pattern, and red flags below.`
        : 'Submitted by an Anonymous Community Analyst. Review the dossier carefully.',
      requires_str_form: decisionTaken === 'file_str',
      bank_screen: {
        profile: {
          customer_type: customerType,
          difficulty_tier: difficulty
        },
        documents: [
          {
            id: 'comm-doc-1',
            title: 'Analyst Observation Summary',
            excerpt: transactionBehavior
          }
        ],
        transactions: [
          {
            id: 'comm-tx-1',
            date: 'Fictional-T0',
            amount: 'Pattern Alert',
            direction: 'REVIEW',
            counterparty: customerType,
            note: transactionBehavior
          }
        ]
      },
      clues: [
        { id: 'comm-rf-1', label: redFlags, is_red_flag: decisionTaken !== 'clear_alert' },
        { id: 'comm-rh-1', label: 'Standard account onboarding metadata (Red Herring)', is_red_flag: false }
      ],
      traps: [],
      hint: `Focus on how "${customerType}" aligns with the observed transaction behaviour.`,
      str_rubric:
        decisionTaken === 'file_str'
          ? {
              required_keywords: redFlags
                .toLowerCase()
                .split(/\s+/)
                .filter((w) => w.length >= 5)
                .slice(0, 3),
              expected_typology: 'community_reported',
              expected_subject: customerType
            }
          : undefined,
      options: stage1Options
    }
  ];

  // Award community badges (FR-15)
  const badgesEarned = [];
  if (crimeSteps >= 3) badgesEarned.push('scenario-architect');
  if (difficulty === 'advanced' || difficulty === 'expert') badgesEarned.push('expert-crafter');

  return {
    badgesEarned,
    complexityScore: Math.min(5, Math.max(1, crimeSteps)),
    casePayload: {
      variation_pools: {},
      stages
    }
  };
}

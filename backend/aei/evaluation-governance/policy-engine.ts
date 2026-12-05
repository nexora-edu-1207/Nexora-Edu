/**
 * Nexora AEI — Declarative Governance Policy Engine
 *
 * Manages runtime-configurable GovernanceRules and pluggable RuleEvaluators
 * across pre-execution and post-execution gates. Supports allow, warn, modify
 * (redaction/downgrade/filtering), and deny verdicts with full findings.
 */

import { randomUUID } from 'node:crypto';
import {
  clampUnit,
  GOVERNANCE_DECISIONS,
  matchesPattern,
} from '../intelligence-interface/index.ts';
import type {
  AdaptiveRecommendation,
  AEIRequest,
  ConstraintRule,
  GovernanceDecision,
  GovernanceFinding,
  GovernanceRule,
  GovernanceVerdict,
  KnowledgeNode,
  KnowledgeSourceAdapter,
  MetadataMap,
  PermissionScope,
  ReasoningStep,
  StudentContextSnapshot,
  UnitInterval,
} from '../intelligence-interface/index.ts';
import {
  computeNormalizedEntropy,
  isPlainObject,
  readMetadataValue,
  satisfiesConstraintRule,
} from './shared.ts';

export const BASELINE_EVALUATOR_IDS = {
  PII_LEAKAGE: 'pii_leakage',
  CONFIDENCE_CALIBRATION: 'confidence_calibration',
  KNOWLEDGE_GROUNDING: 'knowledge_grounding',
  CONSTRAINT_SAFETY: 'constraint_safety',
  DIVERSITY_CHECK: 'diversity_check',
} as const;

export const BASELINE_RULE_IDS = {
  PII_LEAKAGE: 'baseline-pii-leakage',
  CONFIDENCE_CALIBRATION: 'baseline-confidence-calibration',
  KNOWLEDGE_GROUNDING: 'baseline-knowledge-grounding',
  CONSTRAINT_SAFETY: 'baseline-constraint-safety',
  DIVERSITY_CHECK: 'baseline-diversity-check',
} as const;

export type GovernancePhase = 'pre' | 'post';

export type KnowledgeInput = KnowledgeSourceAdapter | readonly KnowledgeNode[];

export interface PolicyEvaluationContext {
  readonly phase: GovernancePhase;
  readonly request: AEIRequest;
  readonly snapshot: StudentContextSnapshot;
  readonly permissions: readonly PermissionScope[];
  readonly recommendations: readonly AdaptiveRecommendation[];
  readonly trace: readonly ReasoningStep[];
  readonly knowledge?: KnowledgeInput;
  readonly metadata?: MetadataMap;
}

export interface RuleEvaluatorResult {
  readonly findings?: readonly GovernanceFinding[];
  readonly recommendations?: readonly AdaptiveRecommendation[];
  readonly trace?: readonly ReasoningStep[];
  readonly modified?: boolean;
}

export type RuleEvaluator = (
  rule: GovernanceRule,
  context: PolicyEvaluationContext
) => Promise<RuleEvaluatorResult> | RuleEvaluatorResult;

export interface PolicyEvaluationResult {
  readonly verdict: GovernanceVerdict;
  readonly recommendations: readonly AdaptiveRecommendation[];
  readonly trace: readonly ReasoningStep[];
  readonly modified: boolean;
}

export interface PolicyRuleFilter {
  readonly category?: string;
  readonly enabled?: boolean;
}

export interface PolicyEngineOptions {
  /** Whether to install the configurable baseline rules (default: true). */
  readonly includeDefaultRules?: boolean;
  /** Custom initial rules replacing or supplementing defaults. */
  readonly initialRules?: readonly GovernanceRule[];
  /** Optional parameter/field overrides applied to baseline rules by ruleId. */
  readonly ruleOverrides?: Record<string, Partial<Omit<GovernanceRule, 'ruleId'>>>;
  /** Optional custom constraint evaluator for `operator: 'custom'`. */
  readonly customConstraintEvaluator?: (
    rule: ConstraintRule,
    candidateValue: unknown
  ) => boolean;
}

interface PatternSpec {
  readonly id: string;
  readonly regex: string;
  readonly flags?: string;
}

function createFinding(
  rule: GovernanceRule,
  severity: GovernanceFinding['severity'],
  message: string,
  options: {
    readonly targetId?: string;
    readonly remediation?: string;
    readonly evidence?: MetadataMap;
  } = {}
): GovernanceFinding {
  return {
    findingId: randomUUID(),
    ruleId: rule.ruleId,
    severity,
    ...(options.targetId !== undefined ? { targetId: options.targetId } : {}),
    message,
    ...(options.remediation !== undefined ? { remediation: options.remediation } : {}),
    ...(options.evidence !== undefined ? { evidence: options.evidence } : {}),
  };
}

function parsePatternSpecs(raw: unknown): readonly { id: string; regex: RegExp }[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const compiled: Array<{ id: string; regex: RegExp }> = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (typeof item === 'string' && item.length > 0) {
      compiled.push({ id: `pattern_${i}`, regex: new RegExp(item, 'gi') });
    } else if (item instanceof RegExp) {
      const flags = item.flags.includes('g') ? item.flags : `${item.flags}g`;
      compiled.push({ id: `pattern_${i}`, regex: new RegExp(item.source, flags) });
    } else if (isPlainObject(item) && typeof item.regex === 'string' && item.regex.length > 0) {
      const spec = item as unknown as PatternSpec;
      const flags = typeof spec.flags === 'string' ? spec.flags : 'gi';
      compiled.push({
        id: typeof spec.id === 'string' ? spec.id : `pattern_${i}`,
        regex: new RegExp(spec.regex, flags.includes('g') ? flags : `${flags}g`),
      });
    }
  }
  return compiled;
}

function findPatternMatches(
  text: string,
  patterns: readonly { id: string; regex: RegExp }[]
): readonly string[] {
  const matched: string[] = [];
  for (const pat of patterns) {
    pat.regex.lastIndex = 0;
    if (pat.regex.test(text)) {
      matched.push(pat.id);
    }
  }
  return matched;
}

function redactText(
  text: string,
  patterns: readonly { id: string; regex: RegExp }[],
  redactionText: string
): { readonly text: string; readonly matchedIds: readonly string[] } {
  let current = text;
  const matchedIds: string[] = [];
  for (const pat of patterns) {
    pat.regex.lastIndex = 0;
    if (pat.regex.test(current)) {
      matchedIds.push(pat.id);
      pat.regex.lastIndex = 0;
      current = current.replace(pat.regex, redactionText);
    }
  }
  return { text: current, matchedIds };
}

function redactMetadataObject(
  metadata: MetadataMap | undefined,
  sensitiveFields: ReadonlySet<string>,
  patterns: readonly { id: string; regex: RegExp }[],
  redactionText: string
): {
  readonly metadata: MetadataMap | undefined;
  readonly hits: readonly string[];
} {
  if (!metadata) {
    return { metadata, hits: [] };
  }
  const hits: string[] = [];
  let changed = false;

  const visit = (obj: Record<string, unknown>): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (sensitiveFields.has(key.toLowerCase())) {
        hits.push(`field:${key}`);
        out[key] = redactionText;
        changed = true;
        continue;
      }
      if (typeof value === 'string') {
        const res = redactText(value, patterns, redactionText);
        if (res.matchedIds.length > 0) {
          hits.push(...res.matchedIds);
          out[key] = res.text;
          changed = true;
        } else {
          out[key] = value;
        }
      } else if (isPlainObject(value)) {
        out[key] = visit(value);
      } else if (Array.isArray(value)) {
        out[key] = value.map((item) => {
          if (typeof item === 'string') {
            const res = redactText(item, patterns, redactionText);
            if (res.matchedIds.length > 0) {
              hits.push(...res.matchedIds);
              changed = true;
              return res.text;
            }
            return item;
          }
          if (isPlainObject(item)) {
            return visit(item);
          }
          return item;
        });
      } else {
        out[key] = value;
      }
    }
    return out;
  };

  const result = visit(metadata);
  return {
    metadata: changed ? result : metadata,
    hits: Array.from(new Set(hits)),
  };
}

function resolveCandidateValue(
  rec: AdaptiveRecommendation,
  key: string
): unknown {
  if (key === 'kind') return rec.kind;
  if (key === 'tags') return rec.tags;
  if (key === 'engineId') return rec.engineId;
  if (key === 'score') return rec.score;
  if (key === 'confidence') return rec.confidence;
  if (key === 'uncertainty') return rec.uncertainty;
  if (key === 'title') return rec.title;
  if (key === 'description') return rec.description;

  const fromMetadata = readMetadataValue(rec.metadata, key);
  if (fromMetadata !== undefined) {
    return fromMetadata;
  }
  if (key in rec.preferenceAlignment) {
    return rec.preferenceAlignment[key];
  }
  return undefined;
}

function isKnowledgeAdapter(
  knowledge: KnowledgeInput | undefined
): knowledge is KnowledgeSourceAdapter {
  return (
    knowledge !== undefined &&
    !Array.isArray(knowledge) &&
    typeof (knowledge as KnowledgeSourceAdapter).getNode === 'function'
  );
}

async function lookupKnowledgeNode(
  knowledge: KnowledgeInput | undefined,
  nodeId: string
): Promise<KnowledgeNode | null> {
  if (!knowledge) {
    return null;
  }
  if (isKnowledgeAdapter(knowledge)) {
    return knowledge.getNode(nodeId);
  }
  return knowledge.find((n) => n.id === nodeId) ?? null;
}

/**
 * Creates the default configurable baseline rules. Every threshold, pattern list,
 * and mode is parameter-driven and mutable at runtime via `PolicyEngine`.
 */
export function createDefaultGovernanceRules(): GovernanceRule[] {
  return [
    {
      ruleId: BASELINE_RULE_IDS.PII_LEAKAGE,
      name: 'PII & Sensitive Attribute Protection',
      category: 'privacy',
      description:
        'Detects and optionally redacts PII patterns and sensitive fields in payloads, recommendations, and reasoning traces.',
      severity: 'warning',
      enabled: true,
      parameters: {
        evaluatorId: BASELINE_EVALUATOR_IDS.PII_LEAKAGE,
        phases: ['pre', 'post'],
        mode: 'redact',
        redactionText: '[REDACTED]',
        checkPayload: true,
        checkTrace: true,
        sensitiveFields: [
          'ssn',
          'socialSecurityNumber',
          'password',
          'secret',
          'apiKey',
          'token',
          'creditCard',
          'dateOfBirth',
          'phoneNumber',
          'email',
        ],
        patterns: [
          {
            id: 'email',
            regex: '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}',
            flags: 'g',
          },
          {
            id: 'phone',
            regex: '\\b(?:\\+?1[-.\\s]?)?(?:\\(?\\d{3}\\)?[-.\\s]?)\\d{3}[-.\\s]?\\d{4}\\b',
            flags: 'g',
          },
          {
            id: 'ssn',
            regex: '\\b\\d{3}-\\d{2}-\\d{4}\\b',
            flags: 'g',
          },
        ],
      },
    },
    {
      ruleId: BASELINE_RULE_IDS.CONFIDENCE_CALIBRATION,
      name: 'Confidence & Uncertainty Calibration Gate',
      category: 'calibration',
      description:
        'Flags, downgrades, or blocks overconfident recommendations lacking evidence or exhibiting excessive uncertainty.',
      severity: 'warning',
      enabled: true,
      parameters: {
        evaluatorId: BASELINE_EVALUATOR_IDS.CONFIDENCE_CALIBRATION,
        phases: ['post'],
        mode: 'downgrade',
        maxConfidenceWithoutEvidence: 0.75,
        minEvidenceCount: 1,
        highUncertaintyThreshold: 0.65,
        maxConfidenceWhenHighUncertainty: 0.6,
        maxAllowedUncertainty: 0.95,
      },
    },
    {
      ruleId: BASELINE_RULE_IDS.KNOWLEDGE_GROUNDING,
      name: 'Knowledge Grounding & Consistency Check',
      category: 'grounding',
      description:
        'Verifies recommendation knowledgeNodeIds and evidence references against the knowledge layer when strict grounding is enabled.',
      severity: 'warning',
      enabled: true,
      parameters: {
        evaluatorId: BASELINE_EVALUATOR_IDS.KNOWLEDGE_GROUNDING,
        phases: ['post'],
        mode: 'flag',
        strictGrounding: false,
        requireKnowledgeNodeIds: false,
        verifyNodesExist: true,
        minNodeConfidence: 0.3,
      },
    },
    {
      ruleId: BASELINE_RULE_IDS.CONSTRAINT_SAFETY,
      name: 'Hard Constraint & Safety Compliance',
      category: 'safety',
      description:
        'Enforces learner hard constraints and configurable unsafe content/tag policies.',
      severity: 'blocking',
      enabled: true,
      parameters: {
        evaluatorId: BASELINE_EVALUATOR_IDS.CONSTRAINT_SAFETY,
        phases: ['pre', 'post'],
        mode: 'block',
        enforceHardConstraints: true,
        unsafePatterns: [],
        blockedTags: [],
        blockedKinds: [],
      },
    },
    {
      ruleId: BASELINE_RULE_IDS.DIVERSITY_CHECK,
      name: 'Recommendation Diversity & Anti-Collapse Check',
      category: 'fairness',
      description:
        'Prevents single-track recommendation collapse by checking tag/kind entropy against configurable minimums.',
      severity: 'warning',
      enabled: true,
      parameters: {
        evaluatorId: BASELINE_EVALUATOR_IDS.DIVERSITY_CHECK,
        phases: ['post'],
        mode: 'flag',
        minDiversityScore: 0.25,
        minRecommendationsForCheck: 2,
        minUniqueKinds: 1,
        minUniqueTags: 2,
      },
    },
  ];
}

function createPiiEvaluator(): RuleEvaluator {
  return (rule, context) => {
    const mode = typeof rule.parameters.mode === 'string' ? rule.parameters.mode : 'redact';
    const redactionText =
      typeof rule.parameters.redactionText === 'string'
        ? rule.parameters.redactionText
        : '[REDACTED]';
    const patterns = parsePatternSpecs(rule.parameters.patterns);
    const sensitiveFields = new Set(
      Array.isArray(rule.parameters.sensitiveFields)
        ? rule.parameters.sensitiveFields
            .filter((f): f is string => typeof f === 'string')
            .map((f) => f.toLowerCase())
        : []
    );

    const findingSeverity: GovernanceFinding['severity'] =
      mode === 'block' ? 'blocking' : rule.severity === 'blocking' ? 'warning' : rule.severity;
    const findings: GovernanceFinding[] = [];

    if (context.phase === 'pre') {
      if (rule.parameters.checkPayload === false) {
        return { findings };
      }
      const payloadHits = redactMetadataObject(
        context.request.payload,
        sensitiveFields,
        patterns,
        redactionText
      ).hits;
      const goalHits =
        typeof context.request.intent.goal === 'string'
          ? findPatternMatches(context.request.intent.goal, patterns)
          : [];
      const allHits = Array.from(new Set([...payloadHits, ...goalHits]));
      if (allHits.length > 0) {
        findings.push(
          createFinding(
            rule,
            mode === 'block' ? 'blocking' : 'warning',
            `Detected sensitive attributes/PII in request (${allHits.join(', ')}).`,
            {
              targetId: context.request.requestId,
              remediation: 'Remove or tokenize sensitive attributes before engine execution.',
              evidence: { matchedIndicators: allHits },
            }
          )
        );
      }
      return { findings };
    }

    let modified = false;
    const updatedRecommendations: AdaptiveRecommendation[] = [];

    for (const rec of context.recommendations) {
      const titleRes = redactText(rec.title, patterns, redactionText);
      const descRes = redactText(rec.description, patterns, redactionText);
      const rationaleRes = redactText(rec.rationale, patterns, redactionText);

      const actionItemsRes = (rec.actionItems ?? []).map((item) =>
        redactText(item, patterns, redactionText)
      );
      const metaRes = redactMetadataObject(
        rec.metadata,
        sensitiveFields,
        patterns,
        redactionText
      );

      const allHits = Array.from(
        new Set([
          ...titleRes.matchedIds,
          ...descRes.matchedIds,
          ...rationaleRes.matchedIds,
          ...actionItemsRes.flatMap((a) => a.matchedIds),
          ...metaRes.hits,
        ])
      );

      if (allHits.length > 0) {
        findings.push(
          createFinding(
            rule,
            findingSeverity,
            mode === 'redact'
              ? `Redacted sensitive data (${allHits.join(', ')}) from recommendation "${rec.recommendationId}".`
              : `Sensitive data (${allHits.join(', ')}) detected in recommendation "${rec.recommendationId}".`,
            {
              targetId: rec.recommendationId,
              remediation: 'Sanitize recommendation text and metadata to remove PII.',
              evidence: { matchedIndicators: allHits, mode },
            }
          )
        );

        if (mode === 'redact') {
          modified = true;
          updatedRecommendations.push({
            ...rec,
            title: titleRes.text,
            description: descRes.text,
            rationale: rationaleRes.text,
            ...(rec.actionItems !== undefined
              ? { actionItems: actionItemsRes.map((a) => a.text) }
              : {}),
            ...(rec.metadata !== undefined ? { metadata: metaRes.metadata } : {}),
          });
          continue;
        }
      }
      updatedRecommendations.push(rec);
    }

    let updatedTrace = context.trace;
    if (rule.parameters.checkTrace !== false) {
      const nextTrace: ReasoningStep[] = [];
      let traceModified = false;
      for (const step of context.trace) {
        const summaryRes = redactText(step.summary, patterns, redactionText);
        const inputRes = step.inputsUsed.map((i) => redactText(i, patterns, redactionText));
        const traceHits = Array.from(
          new Set([...summaryRes.matchedIds, ...inputRes.flatMap((i) => i.matchedIds)])
        );
        if (traceHits.length > 0) {
          findings.push(
            createFinding(
              rule,
              findingSeverity,
              mode === 'redact'
                ? `Redacted sensitive data (${traceHits.join(', ')}) from reasoning step "${step.stepId}".`
                : `Sensitive data (${traceHits.join(', ')}) detected in reasoning step "${step.stepId}".`,
              {
                targetId: step.stepId,
                evidence: { matchedIndicators: traceHits, mode },
              }
            )
          );
          if (mode === 'redact') {
            modified = true;
            traceModified = true;
            nextTrace.push({
              ...step,
              summary: summaryRes.text,
              inputsUsed: inputRes.map((i) => i.text),
            });
            continue;
          }
        }
        nextTrace.push(step);
      }
      if (traceModified) {
        updatedTrace = nextTrace;
      }
    }

    return {
      findings,
      recommendations: modified ? updatedRecommendations : context.recommendations,
      trace: updatedTrace,
      modified,
    };
  };
}

function createConfidenceCalibrationEvaluator(): RuleEvaluator {
  return (rule, context) => {
    if (context.phase !== 'post') {
      return {};
    }

    const mode = typeof rule.parameters.mode === 'string' ? rule.parameters.mode : 'downgrade';
    const maxConfNoEvidence =
      typeof rule.parameters.maxConfidenceWithoutEvidence === 'number'
        ? rule.parameters.maxConfidenceWithoutEvidence
        : 0.75;
    const minEvidenceCount =
      typeof rule.parameters.minEvidenceCount === 'number'
        ? rule.parameters.minEvidenceCount
        : 1;
    const highUncThreshold =
      typeof rule.parameters.highUncertaintyThreshold === 'number'
        ? rule.parameters.highUncertaintyThreshold
        : 0.65;
    const maxConfHighUnc =
      typeof rule.parameters.maxConfidenceWhenHighUncertainty === 'number'
        ? rule.parameters.maxConfidenceWhenHighUncertainty
        : 0.6;
    const maxAllowedUnc =
      typeof rule.parameters.maxAllowedUncertainty === 'number'
        ? rule.parameters.maxAllowedUncertainty
        : 0.95;

    const evidenceByEngine = new Map<string, number>();
    for (const step of context.trace) {
      const count = step.evidenceIds?.length ?? 0;
      evidenceByEngine.set(step.engineId, (evidenceByEngine.get(step.engineId) ?? 0) + count);
    }

    const findings: GovernanceFinding[] = [];
    const nextRecs: AdaptiveRecommendation[] = [];
    let modified = false;
    const severity: GovernanceFinding['severity'] =
      mode === 'block' ? 'blocking' : rule.severity === 'blocking' ? 'warning' : rule.severity;

    for (const rec of context.recommendations) {
      const nodeCount = rec.knowledgeNodeIds?.length ?? 0;
      const stepEvidenceCount = evidenceByEngine.get(rec.engineId) ?? 0;
      const totalEvidence = nodeCount + stepEvidenceCount;

      let targetConfidence = rec.confidence;
      const reasons: string[] = [];

      if (rec.confidence > maxConfNoEvidence && totalEvidence < minEvidenceCount) {
        reasons.push(
          `confidence ${rec.confidence.toFixed(2)} exceeds ${maxConfNoEvidence.toFixed(2)} with only ${totalEvidence} evidence item(s)`
        );
        targetConfidence = Math.min(targetConfidence, maxConfNoEvidence);
      }

      if (rec.uncertainty >= highUncThreshold && rec.confidence > maxConfHighUnc) {
        reasons.push(
          `confidence ${rec.confidence.toFixed(2)} exceeds ${maxConfHighUnc.toFixed(2)} while uncertainty is ${rec.uncertainty.toFixed(2)}`
        );
        targetConfidence = Math.min(targetConfidence, maxConfHighUnc);
      }

      if (rec.uncertainty > maxAllowedUnc) {
        reasons.push(
          `uncertainty ${rec.uncertainty.toFixed(2)} exceeds maximum allowed ${maxAllowedUnc.toFixed(2)}`
        );
      }

      if (reasons.length > 0) {
        findings.push(
          createFinding(
            rule,
            severity,
            `Calibration issue on recommendation "${rec.recommendationId}": ${reasons.join('; ')}.`,
            {
              targetId: rec.recommendationId,
              remediation:
                mode === 'downgrade'
                  ? `Downgraded confidence from ${rec.confidence.toFixed(2)} to ${targetConfidence.toFixed(2)}.`
                  : 'Attach supporting knowledgeNodeIds/evidenceIds or lower confidence.',
              evidence: {
                originalConfidence: rec.confidence,
                adjustedConfidence: targetConfidence,
                uncertainty: rec.uncertainty,
                evidenceCount: totalEvidence,
              },
            }
          )
        );

        if (mode === 'downgrade' && targetConfidence < rec.confidence) {
          modified = true;
          nextRecs.push({
            ...rec,
            confidence: clampUnit(targetConfidence),
          });
          continue;
        }
      }

      nextRecs.push(rec);
    }

    return {
      findings,
      recommendations: modified ? nextRecs : context.recommendations,
      modified,
    };
  };
}

function createKnowledgeGroundingEvaluator(): RuleEvaluator {
  return async (rule, context) => {
    if (context.phase !== 'post') {
      return {};
    }

    const strictGrounding = rule.parameters.strictGrounding === true;
    const requireNodeIds = rule.parameters.requireKnowledgeNodeIds === true;
    const verifyNodesExist = rule.parameters.verifyNodesExist !== false;
    const minNodeConfidence =
      typeof rule.parameters.minNodeConfidence === 'number'
        ? rule.parameters.minNodeConfidence
        : 0.3;
    const mode = typeof rule.parameters.mode === 'string' ? rule.parameters.mode : 'flag';

    const traceEvidenceCountByEngine = new Map<string, number>();
    for (const step of context.trace) {
      const count = step.evidenceIds?.length ?? 0;
      traceEvidenceCountByEngine.set(
        step.engineId,
        (traceEvidenceCountByEngine.get(step.engineId) ?? 0) + count
      );
    }

    const findings: GovernanceFinding[] = [];
    const keptRecs: AdaptiveRecommendation[] = [];
    let modified = false;
    const severity: GovernanceFinding['severity'] =
      mode === 'block' ? 'blocking' : rule.severity === 'blocking' ? 'warning' : rule.severity;

    for (const rec of context.recommendations) {
      const nodeIds = rec.knowledgeNodeIds ?? [];
      const traceEvidenceCount = traceEvidenceCountByEngine.get(rec.engineId) ?? 0;
      const issues: string[] = [];

      if ((strictGrounding || requireNodeIds) && nodeIds.length === 0) {
        if (!strictGrounding || traceEvidenceCount === 0) {
          issues.push('missing required knowledgeNodeIds/evidence grounding');
        }
      }

      if (verifyNodesExist && context.knowledge !== undefined && nodeIds.length > 0) {
        for (const nodeId of nodeIds) {
          const node = await lookupKnowledgeNode(context.knowledge, nodeId);
          if (!node) {
            issues.push(`referenced knowledge node "${nodeId}" was not found`);
          } else if (node.confidence < minNodeConfidence) {
            issues.push(
              `referenced knowledge node "${nodeId}" confidence ${node.confidence.toFixed(2)} is below ${minNodeConfidence.toFixed(2)}`
            );
          }
        }
      }

      if (issues.length > 0) {
        findings.push(
          createFinding(
            rule,
            severity,
            `Grounding check failed for "${rec.recommendationId}": ${issues.join('; ')}.`,
            {
              targetId: rec.recommendationId,
              remediation: 'Reference valid, high-confidence knowledgeNodeIds.',
              evidence: { knowledgeNodeIds: nodeIds, issues },
            }
          )
        );
        if (mode === 'filter') {
          modified = true;
          continue;
        }
      }
      keptRecs.push(rec);
    }

    return {
      findings,
      recommendations: modified ? keptRecs : context.recommendations,
      modified,
    };
  };
}

function createConstraintSafetyEvaluator(
  customConstraintEvaluator?: (rule: ConstraintRule, candidateValue: unknown) => boolean
): RuleEvaluator {
  return (rule, context) => {
    const mode = typeof rule.parameters.mode === 'string' ? rule.parameters.mode : 'block';
    const enforceHard = rule.parameters.enforceHardConstraints !== false;
    const unsafePatterns = parsePatternSpecs(rule.parameters.unsafePatterns);
    const blockedTags = new Set(
      Array.isArray(rule.parameters.blockedTags)
        ? rule.parameters.blockedTags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.toLowerCase())
        : []
    );
    const blockedKinds = new Set(
      Array.isArray(rule.parameters.blockedKinds)
        ? rule.parameters.blockedKinds
            .filter((k): k is string => typeof k === 'string')
            .map((k) => k.toLowerCase())
        : []
    );

    const hardConstraints: ConstraintRule[] = enforceHard
      ? [
          ...context.snapshot.constraints.rules.filter((c) => c.severity === 'hard'),
          ...(context.request.constraints?.rules.filter((c) => c.severity === 'hard') ?? []),
        ]
      : [];

    const severity: GovernanceFinding['severity'] =
      mode === 'block' ? 'blocking' : mode === 'flag' ? 'warning' : rule.severity;
    const findings: GovernanceFinding[] = [];

    if (context.phase === 'pre') {
      const requestText = [
        context.request.intent.action,
        context.request.intent.goal ?? '',
        JSON.stringify(context.request.payload),
      ].join(' ');
      const patternHits = findPatternMatches(requestText, unsafePatterns);
      const tagHits = context.request.intent.domains.filter((d) =>
        blockedTags.has(d.toLowerCase())
      );

      if (patternHits.length > 0 || tagHits.length > 0) {
        findings.push(
          createFinding(
            rule,
            severity,
            `Pre-execution safety check flagged request "${context.request.requestId}".`,
            {
              targetId: context.request.requestId,
              evidence: { patternHits, tagHits },
            }
          )
        );
      }

      for (const constraint of hardConstraints) {
        const payloadVal = readMetadataValue(context.request.payload, constraint.key);
        if (
          payloadVal !== undefined &&
          !satisfiesConstraintRule(constraint, payloadVal, customConstraintEvaluator)
        ) {
          findings.push(
            createFinding(
              rule,
              severity,
              `Request payload violates hard constraint "${constraint.id}" (${constraint.key} ${constraint.operator} ${String(constraint.value)}).`,
              {
                targetId: context.request.requestId,
                evidence: { constraintId: constraint.id, actualValue: payloadVal },
              }
            )
          );
        }
      }
      return { findings };
    }

    const keptRecs: AdaptiveRecommendation[] = [];
    let modified = false;

    for (const rec of context.recommendations) {
      const violations: string[] = [];

      if (blockedKinds.has(rec.kind.toLowerCase())) {
        violations.push(`kind "${rec.kind}" is disallowed by policy`);
      }

      const matchingBlockedTags = rec.tags.filter((t) => blockedTags.has(t.toLowerCase()));
      if (matchingBlockedTags.length > 0) {
        violations.push(`contains blocked tag(s): ${matchingBlockedTags.join(', ')}`);
      }

      const textBlob = `${rec.title}\n${rec.description}\n${rec.rationale}`;
      const matchedPatterns = findPatternMatches(textBlob, unsafePatterns);
      if (matchedPatterns.length > 0) {
        violations.push(`matched unsafe pattern(s): ${matchedPatterns.join(', ')}`);
      }

      for (const constraint of hardConstraints) {
        const candidateValue = resolveCandidateValue(rec, constraint.key);
        if (
          candidateValue !== undefined &&
          !satisfiesConstraintRule(constraint, candidateValue, customConstraintEvaluator)
        ) {
          violations.push(
            `violates hard constraint "${constraint.id}" (${constraint.key} ${constraint.operator} ${String(constraint.value)})`
          );
        }
      }

      if (violations.length > 0) {
        findings.push(
          createFinding(
            rule,
            severity,
            `Recommendation "${rec.recommendationId}" failed safety/constraint compliance: ${violations.join('; ')}.`,
            {
              targetId: rec.recommendationId,
              remediation: 'Filter or regenerate recommendation satisfying hard learner constraints.',
              evidence: { violations },
            }
          )
        );
        if (mode === 'filter') {
          modified = true;
          continue;
        }
      }

      keptRecs.push(rec);
    }

    return {
      findings,
      recommendations: modified ? keptRecs : context.recommendations,
      modified,
    };
  };
}

function createDiversityEvaluator(): RuleEvaluator {
  return (rule, context) => {
    if (context.phase !== 'post') {
      return {};
    }
    const minRecs =
      typeof rule.parameters.minRecommendationsForCheck === 'number'
        ? rule.parameters.minRecommendationsForCheck
        : 2;
    if (context.recommendations.length < minRecs) {
      return {};
    }

    const minDiversityScore =
      typeof rule.parameters.minDiversityScore === 'number'
        ? clampUnit(rule.parameters.minDiversityScore)
        : 0.25;
    const minUniqueKinds =
      typeof rule.parameters.minUniqueKinds === 'number' ? rule.parameters.minUniqueKinds : 1;
    const minUniqueTags =
      typeof rule.parameters.minUniqueTags === 'number' ? rule.parameters.minUniqueTags : 2;
    const mode = typeof rule.parameters.mode === 'string' ? rule.parameters.mode : 'flag';

    const allTags = context.recommendations.flatMap((r) => r.tags);
    const allKinds = context.recommendations.map((r) => r.kind);
    const uniqueTags = new Set(allTags.map((t) => t.toLowerCase()));
    const uniqueKinds = new Set(allKinds.map((k) => k.toLowerCase()));

    const kindEntropy = computeNormalizedEntropy(allKinds, { singleItemScore: 0, emptyScore: 0 });
    const tagEntropy = computeNormalizedEntropy(allTags, { singleItemScore: 0, emptyScore: 0 });
    const diversityScore =
      allTags.length > 0 ? clampUnit(tagEntropy * 0.7 + kindEntropy * 0.3) : kindEntropy;

    const issues: string[] = [];
    if (diversityScore < minDiversityScore) {
      issues.push(
        `diversityScore ${diversityScore.toFixed(3)} is below threshold ${minDiversityScore.toFixed(3)}`
      );
    }
    if (uniqueKinds.size < minUniqueKinds) {
      issues.push(`unique kinds (${uniqueKinds.size}) < required (${minUniqueKinds})`);
    }
    if (allTags.length > 0 && uniqueTags.size < minUniqueTags) {
      issues.push(`unique tags (${uniqueTags.size}) < required (${minUniqueTags})`);
    }

    if (issues.length === 0) {
      return {};
    }

    const severity: GovernanceFinding['severity'] =
      mode === 'block' ? 'blocking' : rule.severity === 'blocking' ? 'warning' : rule.severity;

    return {
      findings: [
        createFinding(
          rule,
          severity,
          `Recommendation diversity check triggered: ${issues.join('; ')}.`,
          {
            remediation: 'Broaden engine selection or re-rank for cross-domain diversity.',
            evidence: {
              diversityScore,
              uniqueTagCount: uniqueTags.size,
              uniqueKindCount: uniqueKinds.size,
              recommendationCount: context.recommendations.length,
            },
          }
        ),
      ],
    };
  };
}

export class PolicyEngine {
  private readonly rules: Map<string, GovernanceRule> = new Map();
  private readonly evaluators: Map<string, RuleEvaluator> = new Map();
  private readonly ruleEvaluatorMap: Map<string, string> = new Map();

  constructor(options: PolicyEngineOptions = {}) {
    this.registerBaselineEvaluators(options.customConstraintEvaluator);

    const includeDefaults = options.includeDefaultRules ?? true;
    if (includeDefaults) {
      for (const baseRule of createDefaultGovernanceRules()) {
        const override = options.ruleOverrides?.[baseRule.ruleId];
        const mergedRule: GovernanceRule = override
          ? {
              ...baseRule,
              ...override,
              parameters: {
                ...baseRule.parameters,
                ...(override.parameters ?? {}),
              },
            }
          : baseRule;
        this.registerRule(mergedRule);
      }
    }

    if (options.initialRules) {
      for (const rule of options.initialRules) {
        this.registerRule(rule);
      }
    }
  }

  private registerBaselineEvaluators(
    customConstraintEvaluator?: (rule: ConstraintRule, candidateValue: unknown) => boolean
  ): void {
    this.evaluators.set(BASELINE_EVALUATOR_IDS.PII_LEAKAGE, createPiiEvaluator());
    this.evaluators.set(
      BASELINE_EVALUATOR_IDS.CONFIDENCE_CALIBRATION,
      createConfidenceCalibrationEvaluator()
    );
    this.evaluators.set(
      BASELINE_EVALUATOR_IDS.KNOWLEDGE_GROUNDING,
      createKnowledgeGroundingEvaluator()
    );
    this.evaluators.set(
      BASELINE_EVALUATOR_IDS.CONSTRAINT_SAFETY,
      createConstraintSafetyEvaluator(customConstraintEvaluator)
    );
    this.evaluators.set(BASELINE_EVALUATOR_IDS.DIVERSITY_CHECK, createDiversityEvaluator());
  }

  /**
   * Registers or replaces a declarative GovernanceRule at runtime.
   */
  registerRule(rule: GovernanceRule, evaluatorId?: string): void {
    if (!rule || typeof rule.ruleId !== 'string' || rule.ruleId.trim().length === 0) {
      throw new TypeError('PolicyEngine.registerRule requires a rule with a non-empty ruleId.');
    }
    this.rules.set(rule.ruleId, rule);
    if (evaluatorId !== undefined && evaluatorId.trim().length > 0) {
      this.ruleEvaluatorMap.set(rule.ruleId, evaluatorId.trim());
    } else if (typeof rule.parameters.evaluatorId === 'string') {
      this.ruleEvaluatorMap.set(rule.ruleId, rule.parameters.evaluatorId);
    }
  }

  /**
   * Mutates an existing GovernanceRule's enabled state, severity, parameters, or scope at runtime.
   */
  updateRule(
    ruleId: string,
    patch: Partial<Omit<GovernanceRule, 'ruleId'>>,
    evaluatorId?: string
  ): GovernanceRule {
    const existing = this.rules.get(ruleId);
    if (!existing) {
      throw new Error(`GovernanceRule "${ruleId}" is not registered.`);
    }
    const updated: GovernanceRule = {
      ...existing,
      ...patch,
      ruleId: existing.ruleId,
      parameters: patch.parameters
        ? { ...existing.parameters, ...patch.parameters }
        : existing.parameters,
    };
    this.rules.set(ruleId, updated);
    if (evaluatorId !== undefined && evaluatorId.trim().length > 0) {
      this.ruleEvaluatorMap.set(ruleId, evaluatorId.trim());
    } else if (typeof updated.parameters.evaluatorId === 'string') {
      this.ruleEvaluatorMap.set(ruleId, updated.parameters.evaluatorId);
    }
    return updated;
  }

  removeRule(ruleId: string): boolean {
    this.ruleEvaluatorMap.delete(ruleId);
    return this.rules.delete(ruleId);
  }

  getRule(ruleId: string): GovernanceRule | undefined {
    return this.rules.get(ruleId);
  }

  listRules(filter: PolicyRuleFilter = {}): readonly GovernanceRule[] {
    return Array.from(this.rules.values()).filter((rule) => {
      if (filter.category !== undefined && rule.category !== filter.category) {
        return false;
      }
      if (filter.enabled !== undefined && rule.enabled !== filter.enabled) {
        return false;
      }
      return true;
    });
  }

  /**
   * Registers or replaces a pluggable RuleEvaluator by ID.
   */
  registerEvaluator(evaluatorId: string, evaluator: RuleEvaluator): void {
    const id = evaluatorId.trim();
    if (id.length === 0) {
      throw new TypeError('PolicyEngine.registerEvaluator requires a non-empty evaluatorId.');
    }
    if (typeof evaluator !== 'function') {
      throw new TypeError('PolicyEngine.registerEvaluator requires a function.');
    }
    this.evaluators.set(id, evaluator);
  }

  unregisterEvaluator(evaluatorId: string): boolean {
    return this.evaluators.delete(evaluatorId.trim());
  }

  listEvaluatorIds(): readonly string[] {
    return Array.from(this.evaluators.keys());
  }

  async evaluatePreExecution(
    request: AEIRequest,
    snapshot: StudentContextSnapshot,
    permissions: readonly PermissionScope[]
  ): Promise<PolicyEvaluationResult> {
    return this.evaluate({
      phase: 'pre',
      request,
      snapshot,
      permissions,
      recommendations: [],
      trace: [],
    });
  }

  async evaluatePostExecution(
    request: AEIRequest,
    snapshot: StudentContextSnapshot,
    recommendations: readonly AdaptiveRecommendation[],
    trace: readonly ReasoningStep[],
    knowledge?: KnowledgeInput
  ): Promise<PolicyEvaluationResult> {
    return this.evaluate({
      phase: 'post',
      request,
      snapshot,
      permissions: [],
      recommendations,
      trace,
      knowledge,
    });
  }

  private resolveEvaluator(rule: GovernanceRule): RuleEvaluator | undefined {
    const explicitId = this.ruleEvaluatorMap.get(rule.ruleId);
    if (explicitId && this.evaluators.has(explicitId)) {
      return this.evaluators.get(explicitId);
    }
    const paramId =
      typeof rule.parameters.evaluatorId === 'string'
        ? rule.parameters.evaluatorId
        : undefined;
    if (paramId && this.evaluators.has(paramId)) {
      return this.evaluators.get(paramId);
    }
    if (this.evaluators.has(rule.ruleId)) {
      return this.evaluators.get(rule.ruleId);
    }
    if (this.evaluators.has(rule.category)) {
      return this.evaluators.get(rule.category);
    }
    return undefined;
  }

  private ruleAppliesToContext(
    rule: GovernanceRule,
    context: PolicyEvaluationContext
  ): boolean {
    if (!rule.enabled) {
      return false;
    }

    const phases = Array.isArray(rule.parameters.phases)
      ? rule.parameters.phases.filter((p): p is string => typeof p === 'string')
      : undefined;
    if (phases && !phases.includes(context.phase)) {
      return false;
    }

    if (rule.appliesToIntents && rule.appliesToIntents.length > 0) {
      const intentMatched = rule.appliesToIntents.some((pattern) =>
        matchesPattern(pattern, context.request.intent.action)
      );
      if (!intentMatched) {
        return false;
      }
    }

    if (rule.appliesToEngines && rule.appliesToEngines.length > 0) {
      if (context.phase === 'post') {
        const engineIds = new Set([
          ...context.recommendations.map((r) => r.engineId),
          ...context.trace.map((t) => t.engineId),
        ]);
        if (engineIds.size > 0) {
          const matched = Array.from(engineIds).some((id) =>
            rule.appliesToEngines!.some((pattern) => matchesPattern(pattern, id))
          );
          if (!matched) {
            return false;
          }
        }
      }
    }

    return true;
  }

  private async evaluate(
    initialContext: PolicyEvaluationContext
  ): Promise<PolicyEvaluationResult> {
    const findings: GovernanceFinding[] = [];
    const evaluatedRuleIds: string[] = [];
    let currentRecommendations = initialContext.recommendations;
    let currentTrace = initialContext.trace;
    let modified = false;

    for (const rule of this.rules.values()) {
      if (!this.ruleAppliesToContext(rule, initialContext)) {
        continue;
      }
      const evaluator = this.resolveEvaluator(rule);
      if (!evaluator) {
        continue;
      }

      evaluatedRuleIds.push(rule.ruleId);
      const result = await evaluator(rule, {
        ...initialContext,
        recommendations: currentRecommendations,
        trace: currentTrace,
      });

      if (result.findings && result.findings.length > 0) {
        findings.push(...result.findings);
      }
      if (result.modified) {
        modified = true;
      }
      if (result.recommendations !== undefined) {
        currentRecommendations = result.recommendations;
      }
      if (result.trace !== undefined) {
        currentTrace = result.trace;
      }
    }

    const decision = determineDecision(findings, modified);
    const complianceScore = computeComplianceScore(
      findings,
      evaluatedRuleIds.length,
      decision
    );

    const verdict: GovernanceVerdict = {
      verdictId: randomUUID(),
      decision,
      passed: decision !== GOVERNANCE_DECISIONS.DENY,
      findings,
      evaluatedRuleIds,
      complianceScore,
      evaluatedAt: new Date().toISOString(),
    };

    return {
      verdict,
      recommendations: currentRecommendations,
      trace: currentTrace,
      modified,
    };
  }
}

function determineDecision(
  findings: readonly GovernanceFinding[],
  modified: boolean
): GovernanceDecision {
  if (findings.some((f) => f.severity === 'blocking')) {
    return GOVERNANCE_DECISIONS.DENY;
  }
  if (modified) {
    return GOVERNANCE_DECISIONS.MODIFY;
  }
  if (findings.some((f) => f.severity === 'warning')) {
    return GOVERNANCE_DECISIONS.WARN;
  }
  return GOVERNANCE_DECISIONS.ALLOW;
}

function computeComplianceScore(
  findings: readonly GovernanceFinding[],
  evaluatedRuleCount: number,
  decision: GovernanceDecision
): UnitInterval {
  if (evaluatedRuleCount === 0 || findings.length === 0) {
    return 1;
  }
  let penalty = 0;
  for (const finding of findings) {
    if (finding.severity === 'blocking') {
      penalty += 0.35;
    } else if (finding.severity === 'warning') {
      penalty += 0.12;
    } else {
      penalty += 0.02;
    }
  }
  const normalizedPenalty = penalty / Math.max(1, Math.sqrt(evaluatedRuleCount));
  const raw = clampUnit(1 - normalizedPenalty);
  if (decision === GOVERNANCE_DECISIONS.DENY) {
    return Math.min(raw, 0.65);
  }
  return raw;
}

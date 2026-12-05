/**
 * Nexora AEI — Dynamic Context-Aware Personalizer
 *
 * Re-ranks and calibrates candidate AdaptiveRecommendations against a learner's
 * live StudentContextSnapshot without hardcoded domain taxonomies or input mutation:
 * - Aligns with `preferences.weights` and scoped `preferences.dimensions`
 * - Scores alignment against `interestScores`, `masteryScores`, and priority-weighted `objectives`
 * - Evaluates hard filtering & soft weighted penalties via `evaluateConstraints`
 * - Balances exploration vs exploitation dynamically using epistemic `uncertainty`
 */

import { evaluateConstraints } from '../context-manager/index.ts';
import type {
  ConstraintEvaluationOptions,
  ConstraintEvaluationResult,
} from '../context-manager/index.ts';
import { clampUnit } from '../intelligence-interface/index.ts';
import type {
  AdaptiveRecommendation,
  AEIRequest,
  ConstraintRule,
  ConstraintSet,
  LearnerObjective,
  MetadataMap,
  StudentContextSnapshot,
  TagScoreMap,
  UnitInterval,
  WeightMap,
} from '../intelligence-interface/index.ts';

export interface PersonalizerWeights {
  readonly baseScore: number;
  readonly preferences: number;
  readonly interests: number;
  readonly objectives: number;
  readonly mastery: number;
}

export interface PersonalizationOptions {
  /** Optional originating request (used for request-scoped constraints and intent facets). */
  readonly request?: AEIRequest;
  /** Factor weights before uncertainty-driven exploitation/exploration adjustment. */
  readonly weights?: Partial<PersonalizerWeights>;
  /** Weight in [0, 1] controlling how strongly soft constraint penalties reduce score (default: 0.7). */
  readonly softPenaltyStrength?: UnitInterval;
  /** Maximum additive exploration/novelty bonus when epistemic uncertainty is 1.0 (default: 0.16). */
  readonly maxExplorationBonus?: UnitInterval;
  /** Whether candidates failing hard constraints are filtered out (default: true). */
  readonly filterHardViolations?: boolean;
  /** Optional custom predicates forwarded to `evaluateConstraints`. */
  readonly constraintOptions?: ConstraintEvaluationOptions;
}

export interface PersonalizedRecommendationDetail {
  readonly recommendationId: string;
  readonly originalScore: UnitInterval;
  readonly personalizedScore: UnitInterval;
  readonly alignmentScore: UnitInterval;
  readonly preferenceScore: UnitInterval | null;
  readonly interestScore: UnitInterval | null;
  readonly objectiveScore: UnitInterval | null;
  readonly masteryScore: UnitInterval | null;
  readonly explorationBonus: number;
  readonly constraintEvaluation: ConstraintEvaluationResult;
}

export interface PersonalizationResult {
  readonly recommendations: readonly AdaptiveRecommendation[];
  readonly filteredRecommendations: readonly AdaptiveRecommendation[];
  readonly details: Readonly<Record<string, PersonalizedRecommendationDetail>>;
  readonly effectiveUncertainty: UnitInterval;
  readonly explorationFactor: UnitInterval;
  readonly exploitationSharpness: number;
}

const DEFAULT_PERSONALIZER_WEIGHTS: PersonalizerWeights = {
  baseScore: 0.3,
  preferences: 0.25,
  interests: 0.22,
  objectives: 0.15,
  mastery: 0.08,
};

function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9\u00c0-\u024f]+/i)
    .filter((token) => token.length >= 2);
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

function buildNormalizedScoreLookup(map: WeightMap | TagScoreMap | undefined): Map<string, number> {
  const lookup = new Map<string, number>();
  if (!map) {
    return lookup;
  }
  for (const [key, val] of Object.entries(map)) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      const normalized = normalizeKey(key);
      if (normalized.length > 0) {
        lookup.set(normalized, val);
      }
    }
  }
  return lookup;
}

function extractCandidateSignals(rec: AdaptiveRecommendation): {
  readonly tagSet: ReadonlySet<string>;
  readonly tokenSet: ReadonlySet<string>;
  readonly alignmentLookup: ReadonlyMap<string, number>;
} {
  const tagSet = new Set<string>();
  tagSet.add(normalizeKey(rec.kind));
  for (const tag of rec.tags) {
    const norm = normalizeKey(tag);
    if (norm.length > 0) {
      tagSet.add(norm);
    }
  }
  for (const nodeId of rec.knowledgeNodeIds ?? []) {
    const norm = normalizeKey(nodeId);
    if (norm.length > 0) {
      tagSet.add(norm);
    }
  }

  const metaTags = rec.metadata?.tags;
  if (Array.isArray(metaTags)) {
    for (const item of metaTags) {
      if (typeof item === 'string' && item.trim().length > 0) {
        tagSet.add(normalizeKey(item));
      }
    }
  }

  const alignmentLookup = buildNormalizedScoreLookup(rec.preferenceAlignment);
  for (const key of alignmentLookup.keys()) {
    tagSet.add(key);
  }

  const tokenSet = new Set<string>([
    ...tokenizeText(rec.title),
    ...tokenizeText(rec.description),
    ...tokenizeText(rec.kind),
  ]);
  for (const tag of tagSet) {
    for (const token of tokenizeText(tag)) {
      tokenSet.add(token);
    }
  }

  return { tagSet, tokenSet, alignmentLookup };
}

function resolveCandidateKeySignal(
  key: string,
  signals: ReturnType<typeof extractCandidateSignals>,
  rec: AdaptiveRecommendation,
  dimension?: string
): number | undefined {
  const normKey = normalizeKey(key);
  const scopedKey = dimension ? `${normalizeKey(dimension)}:${normKey}` : undefined;

  if (scopedKey) {
    const scopedAlign = signals.alignmentLookup.get(scopedKey);
    if (scopedAlign !== undefined) {
      return clampUnit(scopedAlign);
    }
  }

  const directAlign = signals.alignmentLookup.get(normKey);
  if (directAlign !== undefined) {
    return clampUnit(directAlign);
  }

  if (dimension && rec.metadata && dimension in rec.metadata) {
    const dimVal = rec.metadata[dimension];
    if (typeof dimVal === 'string' && normalizeKey(dimVal) === normKey) {
      return 1;
    }
    if (
      Array.isArray(dimVal) &&
      dimVal.some((item) => typeof item === 'string' && normalizeKey(item) === normKey)
    ) {
      return 1;
    }
    if (dimVal && typeof dimVal === 'object' && !Array.isArray(dimVal)) {
      const dimLookup = buildNormalizedScoreLookup(dimVal as WeightMap);
      const fromMap = dimLookup.get(normKey);
      if (fromMap !== undefined) {
        return clampUnit(fromMap);
      }
    }
  }

  if ((scopedKey && signals.tagSet.has(scopedKey)) || signals.tagSet.has(normKey)) {
    return 1;
  }

  const keyTokens = tokenizeText(normKey);
  if (keyTokens.length > 0 && keyTokens.every((t) => signals.tokenSet.has(t))) {
    return 0.65;
  }

  return undefined;
}

function scoreWeightMapAlignment(
  weights: WeightMap,
  signals: ReturnType<typeof extractCandidateSignals>,
  rec: AdaptiveRecommendation,
  dimension?: string
): UnitInterval | null {
  const entries = Object.entries(weights).filter(
    ([k, w]) => k.trim().length > 0 && typeof w === 'number' && Number.isFinite(w) && w > 0
  );
  if (entries.length === 0) {
    return null;
  }

  let totalWeight = 0;
  let matchedWeightedScore = 0;

  for (const [key, weight] of entries) {
    totalWeight += weight;
    const candidateSignal = resolveCandidateKeySignal(key, signals, rec, dimension);
    if (candidateSignal !== undefined) {
      matchedWeightedScore += weight * candidateSignal;
    }
  }

  if (totalWeight <= 0) {
    return null;
  }
  return clampUnit(matchedWeightedScore / totalWeight);
}

function computePreferenceScore(
  snapshot: StudentContextSnapshot,
  signals: ReturnType<typeof extractCandidateSignals>,
  rec: AdaptiveRecommendation
): UnitInterval | null {
  const topScore = scoreWeightMapAlignment(
    snapshot.profile.preferences.weights,
    signals,
    rec
  );

  const dimScores: number[] = [];
  if (snapshot.profile.preferences.dimensions) {
    for (const [dim, dimMap] of Object.entries(snapshot.profile.preferences.dimensions)) {
      const score = scoreWeightMapAlignment(dimMap, signals, rec, dim);
      if (score !== null) {
        dimScores.push(score);
      }
    }
  }

  const avgDimScore =
    dimScores.length > 0
      ? dimScores.reduce((acc, val) => acc + val, 0) / dimScores.length
      : null;

  if (topScore !== null && avgDimScore !== null) {
    return clampUnit(topScore * 0.45 + avgDimScore * 0.55);
  }
  return avgDimScore ?? topScore;
}

function computeInterestScore(
  interestScores: TagScoreMap,
  signals: ReturnType<typeof extractCandidateSignals>,
  rec: AdaptiveRecommendation
): UnitInterval | null {
  const entries = Object.entries(interestScores).filter(
    ([k, v]) => k.trim().length > 0 && typeof v === 'number' && Number.isFinite(v)
  );
  if (entries.length === 0) {
    return null;
  }

  let matchedWeight = 0;
  let matchedCount = 0;
  let maxMatchedInterest = 0;

  for (const [topic, rawInterest] of entries) {
    const interest = clampUnit(rawInterest);
    const presence = resolveCandidateKeySignal(topic, signals, rec);
    if (presence !== undefined && presence > 0) {
      const contrib = interest * presence;
      matchedWeight += contrib;
      matchedCount += 1;
      if (contrib > maxMatchedInterest) {
        maxMatchedInterest = contrib;
      }
    }
  }

  if (matchedCount === 0) {
    return 0.08;
  }

  const meanMatched = matchedWeight / matchedCount;
  const coverageBonus = Math.min(0.15, (matchedCount - 1) * 0.05);
  return clampUnit(maxMatchedInterest * 0.6 + meanMatched * 0.4 + coverageBonus);
}

function computeObjectiveScore(
  objectives: readonly LearnerObjective[],
  signals: ReturnType<typeof extractCandidateSignals>
): UnitInterval | null {
  if (objectives.length === 0) {
    return null;
  }

  let prioritySum = 0;
  let weightedMatchSum = 0;

  for (const obj of objectives) {
    const priority = clampUnit(obj.priority, 0.5);
    if (priority <= 0) {
      continue;
    }
    prioritySum += priority;

    let tagMatch = 0;
    const objTags = (obj.tags ?? []).map(normalizeKey).filter((t) => t.length > 0);
    if (objTags.length > 0) {
      let hits = 0;
      for (const tag of objTags) {
        if (signals.tagSet.has(tag)) {
          hits += 1;
        } else {
          const parts = tokenizeText(tag);
          if (parts.length > 0 && parts.every((p) => signals.tokenSet.has(p))) {
            hits += 0.6;
          }
        }
      }
      tagMatch = clampUnit(hits / objTags.length);
    }

    const labelTokens = tokenizeText(obj.label);
    let lexicalMatch = 0;
    if (labelTokens.length > 0) {
      let tokenHits = 0;
      for (const token of labelTokens) {
        if (signals.tokenSet.has(token)) {
          tokenHits += 1;
        }
      }
      lexicalMatch = clampUnit(tokenHits / labelTokens.length);
    }

    const objAlignment =
      objTags.length > 0
        ? clampUnit(Math.max(tagMatch, tagMatch * 0.7 + lexicalMatch * 0.3))
        : lexicalMatch;
    weightedMatchSum += priority * objAlignment;
  }

  if (prioritySum <= 0) {
    return null;
  }
  return clampUnit(weightedMatchSum / prioritySum);
}

function computeMasteryScore(
  masteryScores: TagScoreMap,
  signals: ReturnType<typeof extractCandidateSignals>,
  rec: AdaptiveRecommendation
): UnitInterval | null {
  const entries = Object.entries(masteryScores).filter(
    ([k, v]) => k.trim().length > 0 && typeof v === 'number' && Number.isFinite(v)
  );
  if (entries.length === 0) {
    return null;
  }

  const masteryLookup = buildNormalizedScoreLookup(masteryScores);

  // 1. Explicit concept-level target mastery map on recommendation metadata
  const rawTargets =
    rec.metadata?.conceptMasteryTargets ?? rec.metadata?.requiredMastery;
  if (rawTargets && typeof rawTargets === 'object' && !Array.isArray(rawTargets)) {
    const targetEntries = Object.entries(rawTargets as WeightMap).filter(
      ([, v]) => typeof v === 'number' && Number.isFinite(v)
    );
    if (targetEntries.length > 0) {
      let fitSum = 0;
      for (const [concept, targetVal] of targetEntries) {
        const learnerVal = masteryLookup.get(normalizeKey(concept)) ?? 0;
        const target = clampUnit(targetVal);
        fitSum += clampUnit(1 - Math.abs(learnerVal - target));
      }
      return clampUnit(fitSum / targetEntries.length);
    }
  }

  // 2. Scalar difficulty / targetMastery metadata compared to relevant mastery (Zone of Proximal Development)
  const rawDifficulty = rec.metadata?.targetMastery ?? rec.metadata?.difficulty;
  const relevantMasteries: number[] = [];
  for (const [concept, score] of entries) {
    if (resolveCandidateKeySignal(concept, signals, rec) !== undefined) {
      relevantMasteries.push(clampUnit(score));
    }
  }
  const conceptIds = Array.isArray(rec.metadata?.conceptIds)
    ? (rec.metadata.conceptIds as readonly unknown[]).filter(
        (id): id is string => typeof id === 'string'
      )
    : [];
  for (const conceptId of conceptIds) {
    const val = masteryLookup.get(normalizeKey(conceptId));
    if (val !== undefined) {
      relevantMasteries.push(val);
    }
  }

  if (typeof rawDifficulty === 'number' && Number.isFinite(rawDifficulty)) {
    const difficulty = clampUnit(rawDifficulty);
    const baseline =
      relevantMasteries.length > 0
        ? relevantMasteries.reduce((a, b) => a + b, 0) / relevantMasteries.length
        : entries.reduce((a, [, v]) => a + clampUnit(v), 0) / entries.length;
    // Slight stretch (+0.1 above current mastery) maximizes Zone of Proximal Development fit.
    const idealTarget = clampUnit(baseline + 0.1);
    return clampUnit(1 - Math.abs(difficulty - idealTarget));
  }

  if (relevantMasteries.length > 0) {
    const avg =
      relevantMasteries.reduce((a, b) => a + b, 0) / relevantMasteries.length;
    return clampUnit(0.35 + 0.65 * avg);
  }

  return null;
}

function mergeConstraintSets(
  snapshotConstraints: ConstraintSet,
  requestConstraints?: ConstraintSet
): ConstraintSet {
  if (!requestConstraints || requestConstraints.rules.length === 0) {
    return snapshotConstraints;
  }

  const byId = new Map<string, ConstraintRule>();
  for (const rule of snapshotConstraints.rules) {
    byId.set(rule.id, rule);
  }
  for (const rule of requestConstraints.rules) {
    byId.set(rule.id, rule);
  }

  return {
    rules: Array.from(byId.values()),
    ...(snapshotConstraints.limits || requestConstraints.limits
      ? {
          limits: {
            ...(snapshotConstraints.limits ?? {}),
            ...(requestConstraints.limits ?? {}),
          },
        }
      : {}),
    updatedAt:
      requestConstraints.updatedAt > snapshotConstraints.updatedAt
        ? requestConstraints.updatedAt
        : snapshotConstraints.updatedAt,
  };
}

function buildConstraintCandidateView(rec: AdaptiveRecommendation): MetadataMap {
  return {
    ...(rec.metadata ?? {}),
    recommendationId: rec.recommendationId,
    engineId: rec.engineId,
    kind: rec.kind,
    title: rec.title,
    description: rec.description,
    score: rec.score,
    confidence: rec.confidence,
    uncertainty: rec.uncertainty,
    tags: rec.tags,
    preferenceAlignment: rec.preferenceAlignment,
    attributes: {
      ...(rec.metadata ?? {}),
      kind: rec.kind,
      tags: rec.tags,
      score: rec.score,
      confidence: rec.confidence,
      uncertainty: rec.uncertainty,
    },
  };
}

function computeNoveltySignal(
  rec: AdaptiveRecommendation,
  signals: ReturnType<typeof extractCandidateSignals>,
  snapshot: StudentContextSnapshot,
  seenTags: ReadonlySet<string>,
  seenKinds: ReadonlySet<string>
): UnitInterval {
  const interestLookup = buildNormalizedScoreLookup(snapshot.profile.interestScores);
  let novelTagCount = 0;
  const candidateTags = rec.tags.map(normalizeKey).filter((t) => t.length > 0);

  for (const tag of candidateTags) {
    const existingInterest = interestLookup.get(tag) ?? 0;
    if (!seenTags.has(tag) && existingInterest < 0.45) {
      novelTagCount += 1;
    } else if (!seenTags.has(tag)) {
      novelTagCount += 0.4;
    }
  }

  const tagNovelty =
    candidateTags.length > 0 ? clampUnit(novelTagCount / candidateTags.length) : 0.25;
  const kindNovelty = !seenKinds.has(normalizeKey(rec.kind)) ? 1 : 0;
  const intrinsicUnc = clampUnit(rec.uncertainty, 0.3);

  // Also check if candidate covers unseen tokens relative to already-selected items
  const coverageBonus = signals.tagSet.size > 0 ? tagNovelty : 0.25;
  return clampUnit(coverageBonus * 0.55 + kindNovelty * 0.25 + intrinsicUnc * 0.2);
}

/**
 * Dynamically personalizes and re-ranks candidate recommendations against the
 * learner's live StudentContextSnapshot without mutating any inputs.
 */
export function personalizeRecommendations(
  recommendations: readonly AdaptiveRecommendation[],
  snapshot: StudentContextSnapshot,
  options: PersonalizationOptions = {}
): PersonalizationResult {
  const effectiveWeights: PersonalizerWeights = {
    ...DEFAULT_PERSONALIZER_WEIGHTS,
    ...options.weights,
  };
  const softPenaltyStrength = clampUnit(options.softPenaltyStrength ?? 0.7);
  const maxExplorationBonus = clampUnit(options.maxExplorationBonus ?? 0.16);
  const filterHardViolations = options.filterHardViolations ?? true;

  const learnerUncertainty = clampUnit(snapshot.profile.preferences.uncertainty, 0.5);
  const learnerConfidence = clampUnit(snapshot.profile.preferences.confidence, 0.5);
  // Higher epistemic uncertainty shifts balance toward exploration; high confidence sharpens exploitation.
  const effectiveUncertainty = clampUnit(
    learnerUncertainty * 0.7 + (1 - learnerConfidence) * 0.3
  );
  const explorationFactor = effectiveUncertainty;
  const exploitationSharpness = 1 + (1 - effectiveUncertainty) * 0.45;

  const mergedConstraints = mergeConstraintSets(
    snapshot.constraints,
    options.request?.constraints
  );

  interface ScoredCandidate {
    readonly original: AdaptiveRecommendation;
    readonly signals: ReturnType<typeof extractCandidateSignals>;
    readonly originalScore: UnitInterval;
    readonly preferenceScore: UnitInterval | null;
    readonly interestScore: UnitInterval | null;
    readonly objectiveScore: UnitInterval | null;
    readonly masteryScore: UnitInterval | null;
    readonly alignmentScore: UnitInterval;
    readonly basePersonalizedScore: UnitInterval;
    readonly constraintEvaluation: ConstraintEvaluationResult;
  }

  const passedCandidates: ScoredCandidate[] = [];
  const filteredOut: AdaptiveRecommendation[] = [];

  for (const rec of recommendations) {
    const signals = extractCandidateSignals(rec);
    const originalScore = clampUnit(rec.score, 0);

    const preferenceScore = computePreferenceScore(snapshot, signals, rec);
    const interestScore = computeInterestScore(snapshot.profile.interestScores, signals, rec);
    const objectiveScore = computeObjectiveScore(snapshot.profile.objectives, signals);
    const masteryScore = computeMasteryScore(snapshot.profile.masteryScores, signals, rec);

    // Aggregate only active context dimensions so cold-start profiles are never artificially suppressed.
    const activeFactors: Array<{ readonly score: number; readonly weight: number }> = [];
    if (preferenceScore !== null) {
      activeFactors.push({ score: preferenceScore, weight: effectiveWeights.preferences });
    }
    if (interestScore !== null) {
      activeFactors.push({ score: interestScore, weight: effectiveWeights.interests });
    }
    if (objectiveScore !== null) {
      activeFactors.push({ score: objectiveScore, weight: effectiveWeights.objectives });
    }
    if (masteryScore !== null) {
      activeFactors.push({ score: masteryScore, weight: effectiveWeights.mastery });
    }

    let alignmentScore = originalScore;
    let factorWeightSum = 0;
    let factorScoreSum = 0;
    for (const factor of activeFactors) {
      factorWeightSum += factor.weight;
      factorScoreSum += factor.score * factor.weight;
    }
    if (factorWeightSum > 0) {
      alignmentScore = clampUnit(factorScoreSum / factorWeightSum);
    }

    // Exploitation sharpening: when confidence is high, amplify high-alignment differentiation.
    const sharpenedAlignment =
      factorWeightSum > 0
        ? clampUnit(Math.pow(alignmentScore, 1 / exploitationSharpness))
        : alignmentScore;

    const baseWeight = effectiveWeights.baseScore * (0.7 + 0.3 * effectiveUncertainty);
    const alignWeight = factorWeightSum * exploitationSharpness;
    const totalBlendWeight = baseWeight + alignWeight;

    const rawBlended =
      totalBlendWeight > 0
        ? clampUnit((originalScore * baseWeight + sharpenedAlignment * alignWeight) / totalBlendWeight)
        : originalScore;

    const constraintEvaluation = evaluateConstraints(
      buildConstraintCandidateView(rec),
      mergedConstraints,
      options.constraintOptions
    );

    if (!constraintEvaluation.hardPassed && filterHardViolations) {
      filteredOut.push({
        ...rec,
        tags: [...rec.tags],
        preferenceAlignment: { ...rec.preferenceAlignment },
        ...(rec.knowledgeNodeIds ? { knowledgeNodeIds: [...rec.knowledgeNodeIds] } : {}),
        ...(rec.actionItems ? { actionItems: [...rec.actionItems] } : {}),
        ...(rec.metadata ? { metadata: structuredClone(rec.metadata) } : {}),
        rationale: `${rec.rationale} [Filtered: violated hard constraint(s) ${constraintEvaluation.violatedHardRules.map((r) => r.ruleId).join(', ')}]`,
      });
      continue;
    }

    const hardMultiplier = constraintEvaluation.hardPassed ? 1 : 0;
    const softMultiplier = clampUnit(1 - softPenaltyStrength * constraintEvaluation.softPenalty);
    const basePersonalizedScore = clampUnit(rawBlended * hardMultiplier * softMultiplier);

    passedCandidates.push({
      original: rec,
      signals,
      originalScore,
      preferenceScore,
      interestScore,
      objectiveScore,
      masteryScore,
      alignmentScore,
      basePersonalizedScore,
      constraintEvaluation,
    });
  }

  // Greedy uncertainty-aware re-ranking (exploitation + diversity/exploration under high uncertainty)
  const remaining = [...passedCandidates];
  const ordered: Array<{
    readonly candidate: ScoredCandidate;
    readonly explorationBonus: number;
    readonly finalScore: UnitInterval;
  }> = [];
  const seenTags = new Set<string>();
  const seenKinds = new Set<string>();

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = -1;
    let bestBonus = 0;

    for (let i = 0; i < remaining.length; i += 1) {
      const candidate = remaining[i];
      const novelty = computeNoveltySignal(
        candidate.original,
        candidate.signals,
        snapshot,
        seenTags,
        seenKinds
      );
      const explorationBonus = Number(
        (maxExplorationBonus * explorationFactor * novelty).toFixed(6)
      );
      const effectiveScore = clampUnit(candidate.basePersonalizedScore + explorationBonus);

      if (
        effectiveScore > bestScore ||
        (effectiveScore === bestScore &&
          candidate.alignmentScore > remaining[bestIdx].alignmentScore)
      ) {
        bestIdx = i;
        bestScore = effectiveScore;
        bestBonus = explorationBonus;
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    ordered.push({
      candidate: chosen,
      explorationBonus: bestBonus,
      finalScore: clampUnit(chosen.basePersonalizedScore + bestBonus),
    });

    seenKinds.add(normalizeKey(chosen.original.kind));
    for (const tag of chosen.original.tags) {
      const norm = normalizeKey(tag);
      if (norm.length > 0) {
        seenTags.add(norm);
      }
    }
  }

  const details: Record<string, PersonalizedRecommendationDetail> = {};
  const personalizedRecommendations: AdaptiveRecommendation[] = ordered.map(
    ({ candidate, explorationBonus, finalScore }) => {
      const rec = candidate.original;

      // Blend uncertainty coherently with confidence so QualityEvaluator calibration remains sound
      const recConf = clampUnit(rec.confidence, 0.5);
      const recUnc = clampUnit(rec.uncertainty, 0.5);
      const blendedUnc = clampUnit(recUnc * 0.65 + effectiveUncertainty * 0.35);
      const coherentUncertainty = clampUnit(
        Math.min(blendedUnc, Math.max(0.05, 1.12 - recConf))
      );

      const updatedAlignment: Record<string, number> = {
        ...rec.preferenceAlignment,
        overall: Number(candidate.alignmentScore.toFixed(4)),
        ...(candidate.preferenceScore !== null
          ? { preferences: Number(candidate.preferenceScore.toFixed(4)) }
          : {}),
        ...(candidate.interestScore !== null
          ? { interests: Number(candidate.interestScore.toFixed(4)) }
          : {}),
        ...(candidate.objectiveScore !== null
          ? { objectives: Number(candidate.objectiveScore.toFixed(4)) }
          : {}),
        ...(candidate.masteryScore !== null
          ? { mastery: Number(candidate.masteryScore.toFixed(4)) }
          : {}),
        constraintCompliance: Number(candidate.constraintEvaluation.complianceScore.toFixed(4)),
      };

      const annotationParts: string[] = [
        `score=${finalScore.toFixed(3)}`,
        `alignment=${candidate.alignmentScore.toFixed(2)}`,
      ];
      if (candidate.interestScore !== null) {
        annotationParts.push(`interests=${candidate.interestScore.toFixed(2)}`);
      }
      if (candidate.preferenceScore !== null) {
        annotationParts.push(`prefs=${candidate.preferenceScore.toFixed(2)}`);
      }
      if (candidate.objectiveScore !== null) {
        annotationParts.push(`objectives=${candidate.objectiveScore.toFixed(2)}`);
      }
      if (candidate.constraintEvaluation.softPenalty > 0) {
        annotationParts.push(
          `softPenalty=${candidate.constraintEvaluation.softPenalty.toFixed(2)}`
        );
      }
      if (explorationBonus > 0.005) {
        annotationParts.push(`exploration=+${explorationBonus.toFixed(3)}`);
      }

      details[rec.recommendationId] = {
        recommendationId: rec.recommendationId,
        originalScore: candidate.originalScore,
        personalizedScore: finalScore,
        alignmentScore: candidate.alignmentScore,
        preferenceScore: candidate.preferenceScore,
        interestScore: candidate.interestScore,
        objectiveScore: candidate.objectiveScore,
        masteryScore: candidate.masteryScore,
        explorationBonus,
        constraintEvaluation: candidate.constraintEvaluation,
      };

      return {
        ...rec,
        score: finalScore,
        uncertainty: coherentUncertainty,
        tags: [...rec.tags],
        preferenceAlignment: updatedAlignment,
        ...(rec.knowledgeNodeIds ? { knowledgeNodeIds: [...rec.knowledgeNodeIds] } : {}),
        ...(rec.actionItems ? { actionItems: [...rec.actionItems] } : {}),
        ...(rec.metadata ? { metadata: structuredClone(rec.metadata) } : {}),
        rationale: `${rec.rationale} [Personalized: ${annotationParts.join(', ')}]`,
      };
    }
  );

  return {
    recommendations: personalizedRecommendations,
    filteredRecommendations: filteredOut,
    details,
    effectiveUncertainty,
    explorationFactor,
    exploitationSharpness,
  };
}

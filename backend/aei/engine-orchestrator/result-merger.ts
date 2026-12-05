/**
 * Nexora AEI — Adaptive Result Merger
 *
 * Synthesizes EngineResult outputs across multiple intelligence engines using
 * configurable merge strategies ('weighted_score', 'confidence_weighted',
 * 'consensus', and 'custom'), deduplicates and fuses overlapping
 * recommendations, calibrates combined confidence & uncertainty, and preserves
 * full ReasoningStep provenance.
 */

import { clampUnit } from '../intelligence-interface/index.ts';
import type {
  AdaptiveRecommendation,
  ContextDelta,
  EngineResult,
  OrchestratorPolicy,
  ReasoningStep,
  UnitInterval,
  WeightMap,
} from '../intelligence-interface/index.ts';

export type MergeStrategy = OrchestratorPolicy['mergeStrategy'];

export interface MergeContext {
  readonly strategy: MergeStrategy;
  readonly engineWeights: WeightMap;
  readonly maxRecommendations?: number;
  readonly similarityThreshold: UnitInterval;
  readonly consensusBoost: number;
}

export interface MergeOutput {
  readonly recommendations: readonly AdaptiveRecommendation[];
  readonly reasoningTrace: readonly ReasoningStep[];
  readonly proposedDeltas: readonly ContextDelta[];
  readonly confidence: UnitInterval;
  readonly uncertainty: UnitInterval;
  readonly warnings: readonly string[];
}

export type CustomMergeStrategy = (
  results: readonly EngineResult[],
  context: MergeContext
) => MergeOutput;

export interface MergeResultsOptions {
  readonly strategy: MergeStrategy;
  readonly engineWeights?: WeightMap;
  readonly customMerger?: CustomMergeStrategy;
  readonly maxRecommendations?: number;
  readonly similarityThreshold?: UnitInterval;
  readonly consensusBoost?: number;
  readonly includeMergeReasoningStep?: boolean;
}

interface RecommendationCluster {
  readonly kind: string;
  readonly canonicalId?: string;
  readonly normalizedTitle: string;
  readonly titleTokens: ReadonlySet<string>;
  readonly members: AdaptiveRecommendation[];
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(normalized: string): Set<string> {
  if (normalized.length === 0) {
    return new Set();
  }
  return new Set(normalized.split(' ').filter((token) => token.length > 0));
}

function jaccardSimilarity(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 && b.size === 0) {
    return 1;
  }
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) {
      intersection += 1;
    }
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function getCanonicalId(rec: AdaptiveRecommendation): string | undefined {
  const raw = rec.metadata?.canonicalId;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : undefined;
}

function areSimilarRecommendations(
  cluster: RecommendationCluster,
  candidate: AdaptiveRecommendation,
  candidateCanonicalId: string | undefined,
  candidateNormTitle: string,
  candidateTokens: ReadonlySet<string>,
  similarityThreshold: number
): boolean {
  if (cluster.canonicalId !== undefined && candidateCanonicalId !== undefined) {
    return cluster.canonicalId === candidateCanonicalId;
  }

  if (cluster.kind !== candidate.kind.trim().toLowerCase()) {
    return false;
  }

  if (cluster.normalizedTitle === candidateNormTitle) {
    return true;
  }

  return jaccardSimilarity(cluster.titleTokens, candidateTokens) >= similarityThreshold;
}

function getEngineWeight(engineWeights: WeightMap, engineId: string): number {
  const raw = engineWeights[engineId];
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  return 1;
}

function computeMemberEffectiveWeight(
  rec: AdaptiveRecommendation,
  strategy: Exclude<MergeStrategy, 'custom'>,
  engineWeights: WeightMap
): number {
  const engineWeight = getEngineWeight(engineWeights, rec.engineId);
  if (strategy === 'confidence_weighted') {
    const conf = clampUnit(rec.confidence, 0.5);
    const unc = clampUnit(rec.uncertainty, 0.5);
    return Math.max(1e-4, engineWeight * (0.25 + 0.75 * conf) * (1 - 0.5 * unc));
  }
  return engineWeight;
}

function mergePreferenceAlignments(
  members: readonly AdaptiveRecommendation[],
  weights: readonly number[]
): WeightMap {
  const totals: Record<string, number> = {};
  const weightSums: Record<string, number> = {};

  for (let i = 0; i < members.length; i += 1) {
    const alignment = members[i].preferenceAlignment;
    const w = weights[i];
    for (const [key, val] of Object.entries(alignment)) {
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        continue;
      }
      totals[key] = (totals[key] ?? 0) + val * w;
      weightSums[key] = (weightSums[key] ?? 0) + w;
    }
  }

  const merged: WeightMap = {};
  for (const [key, sum] of Object.entries(totals)) {
    const denom = weightSums[key];
    if (denom > 0) {
      merged[key] = Number((sum / denom).toFixed(6));
    }
  }
  return merged;
}

function uniqueStrings(lists: ReadonlyArray<readonly string[] | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    if (!list) {
      continue;
    }
    for (const item of list) {
      if (!seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
  }
  return out;
}

function fuseCluster(
  cluster: RecommendationCluster,
  strategy: Exclude<MergeStrategy, 'custom'>,
  engineWeights: WeightMap,
  consensusBoost: number
): AdaptiveRecommendation {
  const members = cluster.members;
  const memberWeights = members.map((rec) =>
    computeMemberEffectiveWeight(rec, strategy, engineWeights)
  );
  const weightSum = memberWeights.reduce((acc, w) => acc + w, 0) || 1;

  // Pick primary recommendation with highest weighted score contribution
  let primaryIdx = 0;
  let bestContrib = -1;
  for (let i = 0; i < members.length; i += 1) {
    const contrib = clampUnit(members[i].score, 0) * memberWeights[i];
    if (contrib > bestContrib) {
      bestContrib = contrib;
      primaryIdx = i;
    }
  }
  const primary = members[primaryIdx];

  // Weighted mean score, confidence, uncertainty
  let scoreSum = 0;
  let confSum = 0;
  let uncSum = 0;
  for (let i = 0; i < members.length; i += 1) {
    const w = memberWeights[i];
    scoreSum += clampUnit(members[i].score, 0) * w;
    confSum += clampUnit(members[i].confidence, 0.5) * w;
    uncSum += clampUnit(members[i].uncertainty, 0.5) * w;
  }

  const meanScore = scoreSum / weightSum;
  const meanConfidence = confSum / weightSum;
  const meanUncertainty = uncSum / weightSum;

  const contributingEngineIds = Array.from(new Set(members.map((m) => m.engineId)));
  const consensusCount = contributingEngineIds.length;

  // Disagreement variance across engines
  let variance = 0;
  if (members.length > 1) {
    for (let i = 0; i < members.length; i += 1) {
      const diff = clampUnit(members[i].score, 0) - meanScore;
      variance += memberWeights[i] * diff * diff;
    }
    variance /= weightSum;
  }
  const stdDev = Math.sqrt(variance);

  // Strategy-specific score and consensus calibration
  let finalScore = meanScore;
  if (strategy === 'consensus' && consensusCount > 1) {
    finalScore = clampUnit(meanScore + consensusBoost * (consensusCount - 1));
  } else if (consensusCount > 1) {
    // Mild corroboration tie-breaker when multiple engines agree
    finalScore = clampUnit(meanScore + Math.min(0.08, consensusBoost * 0.25 * (consensusCount - 1)));
  } else {
    finalScore = clampUnit(meanScore);
  }

  const agreementGain = consensusCount > 1 ? 0.08 * (consensusCount - 1) * (1 - stdDev) : 0;
  const disagreementPenalty = stdDev * 0.25;
  const finalConfidence = clampUnit(meanConfidence + agreementGain - disagreementPenalty);
  const finalUncertainty = clampUnit(
    meanUncertainty * Math.pow(0.85, Math.max(0, consensusCount - 1)) + stdDev * 0.3
  );

  const tags = uniqueStrings(members.map((m) => m.tags));
  const knowledgeNodeIds = uniqueStrings(members.map((m) => m.knowledgeNodeIds));
  const actionItems = uniqueStrings(members.map((m) => m.actionItems));
  const preferenceAlignment = mergePreferenceAlignments(members, memberWeights);

  const distinctRationales = uniqueStrings([members.map((m) => m.rationale)]);
  const rationale =
    consensusCount > 1
      ? `${distinctRationales.join(' | ')} [Corroborated by ${consensusCount} engines: ${contributingEngineIds.join(', ')}]`
      : primary.rationale;

  const mergedMetadata: Record<string, unknown> = {};
  for (const member of members) {
    if (member.metadata) {
      Object.assign(mergedMetadata, member.metadata);
    }
  }
  if (consensusCount > 1 || primary.metadata !== undefined) {
    mergedMetadata.contributingEngineIds = contributingEngineIds;
    mergedMetadata.consensusCount = consensusCount;
  }

  return {
    recommendationId: primary.recommendationId,
    engineId: primary.engineId,
    kind: primary.kind,
    title: primary.title,
    description: primary.description,
    score: Number(finalScore.toFixed(6)),
    confidence: Number(finalConfidence.toFixed(6)),
    uncertainty: Number(finalUncertainty.toFixed(6)),
    tags,
    preferenceAlignment,
    ...(knowledgeNodeIds.length > 0 ? { knowledgeNodeIds } : {}),
    ...(actionItems.length > 0 ? { actionItems } : {}),
    rationale,
    ...(Object.keys(mergedMetadata).length > 0 ? { metadata: mergedMetadata } : {}),
  };
}

/**
 * Merges multiple EngineResult objects into a unified, deduplicated, and
 * calibrated set of recommendations, reasoning traces, and context deltas.
 */
export function mergeEngineResults(
  results: readonly EngineResult[],
  options: MergeResultsOptions
): MergeOutput {
  const strategy = options.strategy;
  const engineWeights: WeightMap = options.engineWeights ?? {};
  const similarityThreshold =
    options.similarityThreshold !== undefined
      ? clampUnit(options.similarityThreshold)
      : 0.75;
  const consensusBoost =
    typeof options.consensusBoost === 'number' && Number.isFinite(options.consensusBoost)
      ? Math.max(0, options.consensusBoost)
      : 0.12;

  if (strategy === 'custom') {
    if (typeof options.customMerger !== 'function') {
      throw new TypeError(
        'mergeEngineResults with strategy "custom" requires an options.customMerger function.'
      );
    }
    return options.customMerger(results, {
      strategy,
      engineWeights,
      maxRecommendations: options.maxRecommendations,
      similarityThreshold,
      consensusBoost,
    });
  }

  const usableResults = results.filter(
    (result) => result.status === 'ok' || result.status === 'partial'
  );
  const failedResultsCount = results.filter(
    (result) => result.status === 'error'
  ).length;

  const warnings = uniqueStrings(results.map((r) => r.warnings));
  const proposedDeltas: ContextDelta[] = [];
  const collectedTrace: ReasoningStep[] = [];

  for (const result of results) {
    if (result.reasoningSteps.length > 0) {
      collectedTrace.push(...result.reasoningSteps);
    }
    if (
      (result.status === 'ok' || result.status === 'partial') &&
      result.proposedDeltas &&
      result.proposedDeltas.length > 0
    ) {
      proposedDeltas.push(...result.proposedDeltas);
    }
  }

  // Cluster and deduplicate recommendations across engines
  const clusters: RecommendationCluster[] = [];
  for (const result of usableResults) {
    for (const rec of result.recommendations) {
      const canonicalId = getCanonicalId(rec);
      const normTitle = normalizeText(rec.title);
      const tokens = tokenize(normTitle);

      let targetCluster: RecommendationCluster | undefined;
      for (const existing of clusters) {
        if (
          areSimilarRecommendations(
            existing,
            rec,
            canonicalId,
            normTitle,
            tokens,
            similarityThreshold
          )
        ) {
          targetCluster = existing;
          break;
        }
      }

      if (targetCluster) {
        targetCluster.members.push(rec);
      } else {
        clusters.push({
          kind: rec.kind.trim().toLowerCase(),
          canonicalId,
          normalizedTitle: normTitle,
          titleTokens: tokens,
          members: [rec],
        });
      }
    }
  }

  const fusedRecommendations = clusters.map((cluster) =>
    fuseCluster(cluster, strategy, engineWeights, consensusBoost)
  );

  fusedRecommendations.sort(
    (a, b) =>
      b.score - a.score ||
      b.confidence - a.confidence ||
      a.title.localeCompare(b.title)
  );

  const maxRecs = options.maxRecommendations;
  const finalRecommendations =
    maxRecs !== undefined && Number.isInteger(maxRecs) && maxRecs >= 0
      ? fusedRecommendations.slice(0, maxRecs)
      : fusedRecommendations;

  // Calibrate overall confidence and uncertainty
  let overallConfidence = 0;
  let overallUncertainty = 1;

  if (usableResults.length > 0) {
    let weightTotal = 0;
    let confTotal = 0;
    let uncTotal = 0;

    for (const result of usableResults) {
      const w = getEngineWeight(engineWeights, result.engineId);
      weightTotal += w;
      confTotal += clampUnit(result.confidence, 0.5) * w;
      uncTotal += clampUnit(result.uncertainty, 0.5) * w;
    }

    const baseConf = weightTotal > 0 ? confTotal / weightTotal : 0;
    const baseUnc = weightTotal > 0 ? uncTotal / weightTotal : 1;

    const failurePenalty =
      results.length > 0 ? (failedResultsCount / results.length) * 0.25 : 0;
    const hasConsensus = finalRecommendations.some(
      (rec) => typeof rec.metadata?.consensusCount === 'number' && rec.metadata.consensusCount > 1
    );
    const consensusConfBoost = hasConsensus ? 0.05 : 0;
    const consensusUncReduction = hasConsensus ? 0.05 : 0;

    overallConfidence = Number(
      clampUnit(baseConf * (1 - failurePenalty) + consensusConfBoost).toFixed(6)
    );
    overallUncertainty = Number(
      clampUnit(baseUnc + failurePenalty - consensusUncReduction).toFixed(6)
    );
  }

  if (options.includeMergeReasoningStep !== false) {
    collectedTrace.push({
      stepId: `merge-${strategy}`,
      engineId: 'engine-orchestrator',
      order: collectedTrace.length + 1,
      operation: `merge.${strategy}`,
      summary: `Synthesized ${finalRecommendations.length} recommendation(s) from ${usableResults.length} engine result(s) using "${strategy}" strategy.`,
      inputsUsed: usableResults.map((r) => r.engineId),
      confidence: overallConfidence,
    });
  }

  return {
    recommendations: finalRecommendations,
    reasoningTrace: collectedTrace,
    proposedDeltas,
    confidence: overallConfidence,
    uncertainty: overallUncertainty,
    warnings,
  };
}

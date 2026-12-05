/**
 * Nexora AEI — Adaptive Execution Planner
 *
 * Builds dynamic ExecutionPlans by combining capability negotiation,
 * runtime engine relevance scoring, circuit breaker availability,
 * historical performance telemetry, adaptive feedback weights, and
 * topological dependency wave grouping.
 */

import { randomUUID } from 'node:crypto';
import { clampUnit, negotiateCapabilities } from '../intelligence-interface/index.ts';
import type {
  AEIRequest,
  EngineManifest,
  EnginePerformanceStats,
  ExecutionPlan,
  ExecutionPlanStep,
  IntelligenceEngine,
  OrchestratorPolicy,
  PermissionScope,
  SkippedEnginePlanEntry,
  StudentContextSnapshot,
  UnitInterval,
} from '../intelligence-interface/index.ts';
import type { CircuitAvailability, EngineRegistry } from './engine-registry.ts';

export interface BuildExecutionPlanOptions {
  readonly registry?: EngineRegistry;
  readonly minCapabilityScore?: UnitInterval;
  readonly getStats?: (engineId: string) => EnginePerformanceStats | undefined;
  readonly getCircuitAvailability?: (engineId: string) => CircuitAvailability;
  readonly getAdaptiveWeight?: (engineId: string) => number;
  readonly now?: () => number;
}

interface CandidateStep {
  readonly engine: IntelligenceEngine;
  readonly capabilityScore: UnitInterval;
  readonly relevanceScore: UnitInterval;
  readonly reliabilityScore: UnitInterval;
  readonly latencyFactor: number;
  readonly policyWeight: number;
  readonly adaptiveWeight: number;
  readonly priority: number;
  readonly timeoutMs: number;
  readonly rawDependsOn: readonly string[];
  readonly strictDependencies: boolean;
  readonly capabilityRationale: string;
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function resolveRawDependencies(manifest: EngineManifest, request: AEIRequest): readonly string[] {
  const fromManifest = readStringArray(manifest.metadata?.dependsOn);
  const requestDepsMap = request.metadata?.engineDependencies;
  const fromRequest =
    typeof requestDepsMap === 'object' && requestDepsMap !== null && !Array.isArray(requestDepsMap)
      ? readStringArray((requestDepsMap as Record<string, unknown>)[manifest.engineId])
      : [];

  return Array.from(new Set([...fromManifest, ...fromRequest]));
}

function resolvePolicyWeight(
  manifest: EngineManifest,
  matchedCapabilityIds: readonly string[],
  policy: OrchestratorPolicy
): number {
  const weights = policy.weights;
  if (!weights) {
    return 1;
  }

  const direct = weights[manifest.engineId];
  if (typeof direct === 'number' && Number.isFinite(direct)) {
    return direct;
  }

  for (const capId of matchedCapabilityIds) {
    const capWeight = weights[capId];
    if (typeof capWeight === 'number' && Number.isFinite(capWeight)) {
      return capWeight;
    }
  }

  return 1;
}

/**
 * Computes Bayesian-smoothed reliability in [0, 1] from EnginePerformanceStats.
 * New engines with zero executions start with a neutral prior of 1.0 so they
 * are never starved before accumulating telemetry.
 */
export function computeReliabilityScore(stats: EnginePerformanceStats | undefined): UnitInterval {
  if (!stats || stats.totalExecutions === 0) {
    return 1;
  }
  const smoothedSuccess = (stats.successCount + 2) / (stats.totalExecutions + 2);
  return clampUnit(smoothedSuccess);
}

function computeLatencyFactor(
  stats: EnginePerformanceStats | undefined,
  stepTimeoutMs: number
): number {
  if (!stats || stats.totalExecutions === 0 || stepTimeoutMs <= 0) {
    return 1;
  }
  const ratio = stats.averageLatencyMs / stepTimeoutMs;
  if (ratio <= 0.4) {
    return 1;
  }
  return Math.max(0.5, 1 - 0.35 * Math.min(1, ratio));
}

/**
 * Groups ExecutionPlanSteps into topological execution waves:
 * engines in the same wave have no unmet dependencies on each other and
 * can run concurrently; waves execute sequentially.
 *
 * Throws an Error if a dependency cycle is detected among selected engines.
 */
export function computeExecutionWaves(
  steps: readonly ExecutionPlanStep[]
): readonly (readonly ExecutionPlanStep[])[] {
  if (steps.length === 0) {
    return [];
  }

  const byId = new Map<string, ExecutionPlanStep>();
  for (const step of steps) {
    byId.set(step.engineId, step);
  }

  const remaining = new Map<string, Set<string>>();
  for (const step of steps) {
    const deps = new Set<string>();
    for (const dep of step.dependsOn ?? []) {
      if (byId.has(dep) && dep !== step.engineId) {
        deps.add(dep);
      }
    }
    remaining.set(step.engineId, deps);
  }

  const waves: ExecutionPlanStep[][] = [];
  const placed = new Set<string>();

  while (placed.size < steps.length) {
    const wave: ExecutionPlanStep[] = [];
    for (const step of steps) {
      if (placed.has(step.engineId)) {
        continue;
      }
      const unmet = remaining.get(step.engineId);
      if (!unmet || unmet.size === 0) {
        wave.push(step);
      }
    }

    if (wave.length === 0) {
      const cycleIds = steps
        .filter((s) => !placed.has(s.engineId))
        .map((s) => s.engineId)
        .join(', ');
      throw new Error(`Circular dependency detected among selected engines: [${cycleIds}].`);
    }

    wave.sort((a, b) => b.priority - a.priority || a.engineId.localeCompare(b.engineId));
    waves.push(wave);

    for (const doneStep of wave) {
      placed.add(doneStep.engineId);
    }
    for (const deps of remaining.values()) {
      for (const doneStep of wave) {
        deps.delete(doneStep.engineId);
      }
    }
  }

  return waves;
}

/**
 * Dynamically builds an ExecutionPlan for an AEIRequest without hardcoded routing tables.
 */
export async function buildExecutionPlan(
  request: AEIRequest,
  snapshot: StudentContextSnapshot,
  engines: readonly IntelligenceEngine[],
  permissions: readonly PermissionScope[] | undefined,
  policy: OrchestratorPolicy,
  options: BuildExecutionPlanOptions = {}
): Promise<ExecutionPlan> {
  const now = options.now ?? (() => Date.now());
  const getStats =
    options.getStats ??
    (options.registry ? (id: string) => options.registry?.getStats(id) : () => undefined);
  const getCircuitAvailability =
    options.getCircuitAvailability ??
    (options.registry
      ? (id: string) => options.registry!.evaluateCircuitAvailability(id, policy)
      : () => ({ available: true, state: 'closed' as const }));
  const getAdaptiveWeight =
    options.getAdaptiveWeight ??
    (options.registry ? (id: string) => options.registry!.getAdaptiveWeight(id) : () => 1);

  const engineById = new Map<string, IntelligenceEngine>();
  const manifests: EngineManifest[] = [];
  for (const engine of engines) {
    engineById.set(engine.manifest.engineId, engine);
    manifests.push(engine.manifest);
  }

  const skippedEngines: SkippedEnginePlanEntry[] = [];

  // 1. Dynamic capability + permission negotiation
  const negotiation = negotiateCapabilities(request, manifests, {
    grantedPermissions: permissions,
    minScore: options.minCapabilityScore ?? 0.05,
  });

  for (const rejected of negotiation.rejectedEngines) {
    skippedEngines.push({
      engineId: rejected.engineId,
      relevanceScore: 0,
      reason: rejected.reason,
    });
  }

  // 2. Circuit availability, policy weight, and live relevance scoring
  const candidates: CandidateStep[] = [];

  await Promise.all(
    negotiation.matches.map(async (match) => {
      const engineId = match.engineId;
      const engine = engineById.get(engineId);
      if (!engine) {
        return;
      }

      const circuit = getCircuitAvailability(engineId);
      if (!circuit.available) {
        skippedEngines.push({
          engineId,
          relevanceScore: 0,
          reason: circuit.reason ?? `Circuit breaker state is "${circuit.state}".`,
        });
        return;
      }

      const matchedCapIds = match.matchedCapabilities.map((c) => c.id);
      const policyWeight = resolvePolicyWeight(engine.manifest, matchedCapIds, policy);
      if (policyWeight <= 0) {
        skippedEngines.push({
          engineId,
          relevanceScore: 0,
          reason: `Skipped because policy weight (${policyWeight}) is non-positive.`,
        });
        return;
      }

      let rawRelevance: number;
      try {
        rawRelevance = await engine.assessRelevance(request, snapshot);
      } catch (error) {
        skippedEngines.push({
          engineId,
          relevanceScore: 0,
          reason: `assessRelevance failed: ${error instanceof Error ? error.message : String(error)}.`,
        });
        return;
      }

      const relevanceScore = clampUnit(rawRelevance, 0);
      if (relevanceScore < policy.minRelevanceThreshold) {
        skippedEngines.push({
          engineId,
          relevanceScore,
          reason: `Relevance ${relevanceScore.toFixed(3)} is below minRelevanceThreshold ${policy.minRelevanceThreshold.toFixed(3)}.`,
        });
        return;
      }

      const stats = getStats(engineId);
      const reliabilityScore = computeReliabilityScore(stats);
      const qualityScore = stats ? clampUnit(stats.averageQualityScore, 0.75) : 0.75;
      const adaptiveWeight = Math.max(0.05, getAdaptiveWeight(engineId));

      const requestedTimeout =
        request.timeoutMs !== undefined && Number.isFinite(request.timeoutMs) && request.timeoutMs > 0
          ? request.timeoutMs
          : policy.defaultTimeoutMs;
      const stepTimeoutMs = Math.max(
        1,
        Math.min(requestedTimeout, engine.manifest.defaultTimeoutMs, policy.totalRequestBudgetMs)
      );

      const latencyFactor = computeLatencyFactor(stats, stepTimeoutMs);

      const baseScore =
        relevanceScore * 0.45 +
        match.score * 0.25 +
        reliabilityScore * 0.15 +
        qualityScore * 0.15;
      const priority = Number(
        (baseScore * policyWeight * adaptiveWeight * latencyFactor).toFixed(6)
      );

      candidates.push({
        engine,
        capabilityScore: match.score,
        relevanceScore,
        reliabilityScore,
        latencyFactor,
        policyWeight,
        adaptiveWeight,
        priority,
        timeoutMs: stepTimeoutMs,
        rawDependsOn: resolveRawDependencies(engine.manifest, request),
        strictDependencies: engine.manifest.metadata?.strictDependencies === true,
        capabilityRationale: match.rationale,
      });
    })
  );

  // 3. Rank by combined priority and cap by maxEnginesPerRequest
  candidates.sort(
    (a, b) =>
      b.priority - a.priority ||
      b.relevanceScore - a.relevanceScore ||
      a.engine.manifest.engineId.localeCompare(b.engine.manifest.engineId)
  );

  const maxEngines =
    Number.isInteger(policy.maxEnginesPerRequest) && policy.maxEnginesPerRequest >= 0
      ? policy.maxEnginesPerRequest
      : candidates.length;

  const selectedCandidates = candidates.slice(0, maxEngines);
  for (const overflow of candidates.slice(maxEngines)) {
    skippedEngines.push({
      engineId: overflow.engine.manifest.engineId,
      relevanceScore: overflow.relevanceScore,
      reason: `Exceeded maxEnginesPerRequest (${maxEngines}) with priority ${overflow.priority.toFixed(3)}.`,
    });
  }

  // 4. Resolve capability/engine dependencies dynamically across selected engines
  const capabilityToEngineIds = new Map<string, string[]>();
  const selectedIds = new Set(selectedCandidates.map((c) => c.engine.manifest.engineId));

  for (const candidate of selectedCandidates) {
    for (const cap of candidate.engine.manifest.capabilities) {
      const list = capabilityToEngineIds.get(cap.id) ?? [];
      list.push(candidate.engine.manifest.engineId);
      capabilityToEngineIds.set(cap.id, list);
    }
  }

  // Iteratively prune any candidate with unmet strict dependencies
  let activeCandidates = [...selectedCandidates];
  let changed = true;
  while (changed) {
    changed = false;
    const currentIds = new Set(activeCandidates.map((c) => c.engine.manifest.engineId));
    const nextActive: CandidateStep[] = [];

    for (const candidate of activeCandidates) {
      const engineId = candidate.engine.manifest.engineId;
      let missingStrictDep: string | undefined;

      for (const rawDep of candidate.rawDependsOn) {
        if (rawDep === engineId) {
          continue;
        }
        const resolvedByEngine = currentIds.has(rawDep);
        const capProviders = capabilityToEngineIds.get(rawDep)?.filter((id) => currentIds.has(id) && id !== engineId) ?? [];
        if (!resolvedByEngine && capProviders.length === 0 && candidate.strictDependencies) {
          missingStrictDep = rawDep;
          break;
        }
      }

      if (missingStrictDep !== undefined) {
        skippedEngines.push({
          engineId,
          relevanceScore: candidate.relevanceScore,
          reason: `Strict dependency "${missingStrictDep}" is unavailable or not selected.`,
        });
        selectedIds.delete(engineId);
        changed = true;
      } else {
        nextActive.push(candidate);
      }
    }

    activeCandidates = nextActive;
  }

  const finalSelectedIds = new Set(activeCandidates.map((c) => c.engine.manifest.engineId));
  const selectedSteps: ExecutionPlanStep[] = activeCandidates.map((candidate) => {
    const engineId = candidate.engine.manifest.engineId;
    const resolvedDeps: string[] = [];

    for (const rawDep of candidate.rawDependsOn) {
      if (rawDep === engineId) {
        continue;
      }
      if (finalSelectedIds.has(rawDep)) {
        resolvedDeps.push(rawDep);
      } else {
        const capProviders = capabilityToEngineIds.get(rawDep) ?? [];
        for (const providerId of capProviders) {
          if (finalSelectedIds.has(providerId) && providerId !== engineId) {
            resolvedDeps.push(providerId);
          }
        }
      }
    }

    const uniqueDeps = Array.from(new Set(resolvedDeps));
    const rationaleParts = [
      `relevance=${candidate.relevanceScore.toFixed(3)}`,
      `capability=${candidate.capabilityScore.toFixed(3)}`,
      `reliability=${candidate.reliabilityScore.toFixed(3)}`,
      `weight=${(candidate.policyWeight * candidate.adaptiveWeight).toFixed(3)}`,
      `priority=${candidate.priority.toFixed(3)}`,
      candidate.capabilityRationale,
    ];

    return {
      engineId,
      relevanceScore: candidate.relevanceScore,
      priority: candidate.priority,
      timeoutMs: candidate.timeoutMs,
      ...(uniqueDeps.length > 0 ? { dependsOn: uniqueDeps } : {}),
      rationale: rationaleParts.join('; '),
    };
  });

  // 5. Verify topological validity and determine parallelizability
  const waves = computeExecutionWaves(selectedSteps);
  const parallelizable =
    policy.maxConcurrentEngines > 1 && waves.some((wave) => wave.length > 1);

  return {
    planId: randomUUID(),
    requestId: request.requestId,
    policyId: policy.policyId,
    selectedEngines: selectedSteps,
    skippedEngines,
    parallelizable,
    createdAt: new Date(now()).toISOString(),
  };
}

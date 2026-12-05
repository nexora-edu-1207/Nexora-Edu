/**
 * Nexora AEI — Engine Orchestrator
 *
 * Coordinates dynamic capability/relevance planning, bounded parallel wave
 * execution with per-engine timeouts and AbortControllers, circuit breaking,
 * adaptive multi-engine result synthesis, lifecycle event emission, and
 * learner feedback propagation.
 */

import { randomUUID } from 'node:crypto';
import { CIRCUIT_STATES } from '../intelligence-interface/index.ts';
import type {
  AEIError,
  AEIEventBus,
  AEIRequest,
  AEIResponse,
  CircuitState,
  ContextDelta,
  EngineExecutionContext,
  EnginePerformanceStats,
  EngineResult,
  ExecutionPlan,
  ExecutionPlanStep,
  ExecutionTraceEntry,
  FeedbackEvent,
  IntelligenceEngine,
  KnowledgeSourceAdapter,
  MetadataMap,
  OrchestratorPolicy,
  PermissionScope,
  StudentContextSnapshot,
  WeightMap,
} from '../intelligence-interface/index.ts';
import { EngineRegistry } from './engine-registry.ts';
import type {
  EngineCircuitSnapshot,
  EngineRegistryOptions,
  RegisterEngineOptions,
} from './engine-registry.ts';
import { buildExecutionPlan, computeExecutionWaves } from './planner.ts';
import { mergeEngineResults } from './result-merger.ts';
import type { CustomMergeStrategy } from './result-merger.ts';

export const DEFAULT_ORCHESTRATOR_POLICY: OrchestratorPolicy = {
  policyId: 'default',
  maxConcurrentEngines: 4,
  maxEnginesPerRequest: 6,
  minRelevanceThreshold: 0.2,
  defaultTimeoutMs: 5_000,
  totalRequestBudgetMs: 15_000,
  failureThresholdToOpenCircuit: 3,
  circuitResetTimeoutMs: 30_000,
  mergeStrategy: 'confidence_weighted',
  allowPartialResults: true,
  requireGovernanceCheck: false,
};

export interface EngineOrchestratorOptions {
  readonly policy?: Partial<OrchestratorPolicy>;
  readonly eventBus?: AEIEventBus;
  readonly registry?: EngineRegistry;
  readonly registryOptions?: EngineRegistryOptions;
  readonly customMerger?: CustomMergeStrategy;
  readonly now?: () => number;
}

export interface OrchestrateOptions {
  readonly permissions?: readonly PermissionScope[];
  readonly policyOverride?: Partial<OrchestratorPolicy>;
  readonly customMerger?: CustomMergeStrategy;
  readonly signal?: AbortSignal;
  readonly similarityThreshold?: number;
  readonly consensusBoost?: number;
  readonly onTrace?: (entry: ExecutionTraceEntry) => void;
}

export interface OrchestrationResult extends AEIResponse {
  readonly plan: ExecutionPlan;
  readonly engineResults: readonly EngineResult[];
  readonly proposedDeltas: readonly ContextDelta[];
}

interface SingleEngineExecutionOutcome {
  readonly step: ExecutionPlanStep;
  readonly result: EngineResult;
  readonly trace: ExecutionTraceEntry;
  readonly error?: AEIError;
  readonly circuitOpened: boolean;
}

function mergePolicy(
  base: OrchestratorPolicy,
  override?: Partial<OrchestratorPolicy>
): OrchestratorPolicy {
  if (!override) {
    return base;
  }
  return {
    ...base,
    ...override,
    ...(base.weights || override.weights
      ? { weights: { ...(base.weights ?? {}), ...(override.weights ?? {}) } }
      : {}),
  };
}

function computeQualitySignalFromResult(result: EngineResult): number {
  if (result.recommendations.length === 0) {
    return result.status === 'ok' ? 0.65 : 0.4;
  }
  let scoreSum = 0;
  for (const rec of result.recommendations) {
    scoreSum += rec.score;
  }
  return scoreSum / result.recommendations.length;
}

/**
 * Orchestrates multiple IntelligenceEngines dynamically without hardcoded routing.
 */
export class EngineOrchestrator {
  private policy: OrchestratorPolicy;
  private readonly registry: EngineRegistry;
  private readonly eventBus?: AEIEventBus;
  private readonly customMerger?: CustomMergeStrategy;
  private readonly now: () => number;

  constructor(options: EngineOrchestratorOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.policy = mergePolicy(DEFAULT_ORCHESTRATOR_POLICY, options.policy);
    this.eventBus = options.eventBus;
    this.customMerger = options.customMerger;
    this.registry =
      options.registry ??
      new EngineRegistry({
        failureThresholdToOpenCircuit: this.policy.failureThresholdToOpenCircuit,
        circuitResetTimeoutMs: this.policy.circuitResetTimeoutMs,
        now: this.now,
        ...options.registryOptions,
      });
  }

  registerEngine(engine: IntelligenceEngine, options?: RegisterEngineOptions): void {
    this.registry.register(engine, options);
  }

  unregisterEngine(engineId: string): boolean {
    return this.registry.unregister(engineId);
  }

  listEngines(): readonly IntelligenceEngine[] {
    return this.registry.list();
  }

  getStats(engineId: string): EnginePerformanceStats | undefined {
    return this.registry.getStats(engineId);
  }

  getAllStats(): Readonly<Record<string, EnginePerformanceStats>> {
    return this.registry.getAllStats();
  }

  getCircuitState(
    engineId: string,
    policyOverride?: Partial<OrchestratorPolicy>
  ): CircuitState | undefined {
    const effective = mergePolicy(this.policy, policyOverride);
    return this.registry.getCircuitState(engineId, effective);
  }

  getCircuitSnapshot(
    engineId: string,
    policyOverride?: Partial<OrchestratorPolicy>
  ): EngineCircuitSnapshot | undefined {
    const effective = mergePolicy(this.policy, policyOverride);
    return this.registry.getCircuitSnapshot(engineId, effective);
  }

  getAdaptiveWeight(engineId: string): number {
    return this.registry.getAdaptiveWeight(engineId);
  }

  getPolicy(): OrchestratorPolicy {
    return this.policy;
  }

  updatePolicy(patch: Partial<OrchestratorPolicy>): OrchestratorPolicy {
    this.policy = mergePolicy(this.policy, patch);
    return this.policy;
  }

  /**
   * Builds an adaptive ExecutionPlan combining capability negotiation,
   * live relevance assessment, circuit breaker availability, and adaptive weights.
   */
  async plan(
    request: AEIRequest,
    snapshot: StudentContextSnapshot,
    permissions?: readonly PermissionScope[],
    policyOverride?: Partial<OrchestratorPolicy>
  ): Promise<ExecutionPlan> {
    const effectivePolicy = mergePolicy(this.policy, policyOverride);
    return buildExecutionPlan(
      request,
      snapshot,
      this.registry.list(),
      permissions,
      effectivePolicy,
      {
        registry: this.registry,
        now: this.now,
      }
    );
  }

  /**
   * Plans and executes selected IntelligenceEngines in topological waves with
   * bounded concurrency, timeouts, circuit breaking, and adaptive result synthesis.
   */
  async orchestrate(
    request: AEIRequest,
    snapshot: StudentContextSnapshot,
    knowledge: KnowledgeSourceAdapter,
    options: OrchestrateOptions = {}
  ): Promise<OrchestrationResult> {
    const startedMs = this.now();
    const effectivePolicy = mergePolicy(this.policy, options.policyOverride);
    const totalBudgetMs =
      request.timeoutMs !== undefined &&
      Number.isFinite(request.timeoutMs) &&
      request.timeoutMs > 0
        ? Math.min(effectivePolicy.totalRequestBudgetMs, request.timeoutMs)
        : effectivePolicy.totalRequestBudgetMs;
    const deadlineMs = startedMs + totalBudgetMs;

    const executionTrace: ExecutionTraceEntry[] = [];
    const errors: AEIError[] = [];
    const engineResults: EngineResult[] = [];

    const recordTrace = (entry: ExecutionTraceEntry): void => {
      executionTrace.push(entry);
      options.onTrace?.(entry);
    };

    const plan = await this.plan(
      request,
      snapshot,
      options.permissions,
      options.policyOverride
    );

    for (const skipped of plan.skippedEngines) {
      const circuitState =
        this.registry.getCircuitState(skipped.engineId, effectivePolicy) ??
        CIRCUIT_STATES.CLOSED;
      recordTrace({
        engineId: skipped.engineId,
        phase: 'relevance',
        status: circuitState === CIRCUIT_STATES.OPEN ? 'circuit_open' : 'skipped',
        circuitState,
        relevanceScore: skipped.relevanceScore,
        startedAt: new Date(this.now()).toISOString(),
        durationMs: 0,
        recommendationCount: 0,
        message: skipped.reason,
      });
    }

    await this.emitLifecycleEvent('orchestrator.planned', request.correlationId, {
      requestId: request.requestId,
      plan,
    });

    if (plan.selectedEngines.length > 0) {
      const waves = computeExecutionWaves(plan.selectedEngines);
      const waveAbortController = new AbortController();

      const onExternalAbort = (): void => {
        waveAbortController.abort(options.signal?.reason);
      };
      if (options.signal) {
        if (options.signal.aborted) {
          waveAbortController.abort(options.signal.reason);
        } else {
          options.signal.addEventListener('abort', onExternalAbort, { once: true });
        }
      }

      let abortedEarly = false;

      try {
        for (const wave of waves) {
          if (abortedEarly || waveAbortController.signal.aborted) {
            for (const step of wave) {
              const cState =
                this.registry.getCircuitState(step.engineId, effectivePolicy) ??
                CIRCUIT_STATES.CLOSED;
              recordTrace({
                engineId: step.engineId,
                phase: 'execute',
                status: 'skipped',
                circuitState: cState,
                relevanceScore: step.relevanceScore,
                startedAt: new Date(this.now()).toISOString(),
                durationMs: 0,
                recommendationCount: 0,
                message: 'Skipped due to earlier failure or request cancellation.',
              });
            }
            continue;
          }

          const remainingBudgetMs = deadlineMs - this.now();
          if (remainingBudgetMs <= 0) {
            abortedEarly = true;
            for (const step of wave) {
              const cState =
                this.registry.getCircuitState(step.engineId, effectivePolicy) ??
                CIRCUIT_STATES.CLOSED;
              recordTrace({
                engineId: step.engineId,
                phase: 'execute',
                status: 'timeout',
                circuitState: cState,
                relevanceScore: step.relevanceScore,
                startedAt: new Date(this.now()).toISOString(),
                durationMs: 0,
                recommendationCount: 0,
                message: 'Total request time budget exhausted before wave execution.',
              });
              errors.push({
                code: 'REQUEST_BUDGET_EXCEEDED',
                message: `Request budget exhausted before executing engine "${step.engineId}".`,
                source: step.engineId,
                recoverable: true,
              });
            }
            continue;
          }

          const maxConc = Math.max(1, effectivePolicy.maxConcurrentEngines);
          const outcomes = await this.executeWaveWithConcurrency(
            wave,
            maxConc,
            async (step): Promise<SingleEngineExecutionOutcome> =>
              this.executeSingleStep(
                step,
                request,
                snapshot,
                knowledge,
                options.permissions ?? [],
                effectivePolicy,
                deadlineMs,
                waveAbortController.signal,
                () => {
                  if (!effectivePolicy.allowPartialResults) {
                    abortedEarly = true;
                    waveAbortController.abort(new Error(`Engine "${step.engineId}" failed with allowPartialResults=false.`));
                  }
                }
              )
          );

          for (const outcome of outcomes) {
            recordTrace(outcome.trace);
            engineResults.push(outcome.result);
            if (outcome.error) {
              errors.push(outcome.error);
            }
            if (outcome.circuitOpened) {
              await this.emitLifecycleEvent(
                'orchestrator.circuit_opened',
                request.correlationId,
                {
                  requestId: request.requestId,
                  engineId: outcome.step.engineId,
                  circuitState: CIRCUIT_STATES.OPEN,
                }
              );
            }
            await this.emitLifecycleEvent(
              'orchestrator.engine_completed',
              request.correlationId,
              {
                requestId: request.requestId,
                engineId: outcome.step.engineId,
                status: outcome.trace.status,
                durationMs: outcome.trace.durationMs,
                recommendationCount: outcome.trace.recommendationCount,
              }
            );
          }
        }
      } finally {
        options.signal?.removeEventListener('abort', onExternalAbort);
      }
    }

    // Build dynamic merge weights from plan priorities (already incorporating relevance, reliability, policy & feedback)
    const mergeWeights: WeightMap = {};
    for (const step of plan.selectedEngines) {
      mergeWeights[step.engineId] = Math.max(0.05, step.priority);
    }

    const merged = mergeEngineResults(engineResults, {
      strategy: effectivePolicy.mergeStrategy,
      engineWeights: mergeWeights,
      customMerger: options.customMerger ?? this.customMerger,
      maxRecommendations: request.maxRecommendations,
      similarityThreshold: options.similarityThreshold,
      consensusBoost: options.consensusBoost,
    });

    const mergeStartedAt = new Date(this.now()).toISOString();
    recordTrace({
      engineId: 'engine-orchestrator',
      phase: 'merge',
      status: merged.recommendations.length > 0 || errors.length === 0 ? 'ok' : 'partial',
      circuitState: CIRCUIT_STATES.CLOSED,
      startedAt: mergeStartedAt,
      durationMs: 0,
      recommendationCount: merged.recommendations.length,
      message: `Merged ${engineResults.length} engine result(s) with strategy "${effectivePolicy.mergeStrategy}".`,
    });

    const succeededCount = engineResults.filter(
      (r) => r.status === 'ok' || r.status === 'partial'
    ).length;
    const failedCount = errors.length;

    let responseStatus: AEIResponse['status'];
    if (!effectivePolicy.allowPartialResults && failedCount > 0) {
      responseStatus = 'error';
    } else if (plan.selectedEngines.length === 0) {
      responseStatus = 'partial';
    } else if (succeededCount === 0 && failedCount > 0) {
      responseStatus = 'error';
    } else if (failedCount > 0 || executionTrace.some((t) => t.phase === 'execute' && t.status !== 'ok')) {
      responseStatus = 'partial';
    } else {
      responseStatus = 'ok';
    }

    const totalDurationMs = Math.max(0, this.now() - startedMs);
    const response: OrchestrationResult = {
      responseId: randomUUID(),
      requestId: request.requestId,
      correlationId: request.correlationId,
      learnerId: request.learnerId,
      status: responseStatus,
      recommendations:
        responseStatus === 'error' && !effectivePolicy.allowPartialResults
          ? []
          : merged.recommendations,
      reasoningTrace: merged.reasoningTrace,
      executionTrace,
      confidence: merged.confidence,
      uncertainty: merged.uncertainty,
      durationMs: totalDurationMs,
      ...(errors.length > 0 ? { errors } : {}),
      timestamp: new Date(this.now()).toISOString(),
      ...(merged.warnings.length > 0 ? { metadata: { warnings: merged.warnings } } : {}),
      plan,
      engineResults,
      proposedDeltas: merged.proposedDeltas,
    };

    await this.emitLifecycleEvent('orchestrator.completed', request.correlationId, {
      requestId: request.requestId,
      responseId: response.responseId,
      status: response.status,
      recommendationCount: response.recommendations.length,
      durationMs: response.durationMs,
    });

    return response;
  }

  /**
   * Propagates learner feedback to participating engines (via engine.onFeedback)
   * and updates adaptive engine routing weights and rolling quality telemetry.
   */
  async recordFeedback(
    feedback: FeedbackEvent,
    snapshot: StudentContextSnapshot
  ): Promise<void> {
    const targetIds = this.resolveFeedbackTargets(feedback);

    for (const engineId of targetIds) {
      if (!this.registry.has(engineId)) {
        continue;
      }
      this.registry.applyFeedback(engineId, feedback);
      const engine = this.registry.get(engineId);
      if (engine?.onFeedback) {
        await engine.onFeedback(feedback, snapshot);
      }
    }

    await this.emitLifecycleEvent('orchestrator.feedback_recorded', feedback.requestId, {
      feedbackId: feedback.feedbackId,
      targetEngineIds: targetIds,
      kind: feedback.kind,
      score: feedback.score,
    });
  }

  private resolveFeedbackTargets(feedback: FeedbackEvent): string[] {
    if (feedback.engineId && feedback.engineId.trim().length > 0) {
      return [feedback.engineId];
    }
    const metaIds = feedback.metadata?.contributingEngineIds;
    if (Array.isArray(metaIds)) {
      const filtered = metaIds.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      );
      if (filtered.length > 0) {
        return filtered;
      }
    }
    return this.registry.list().map((e) => e.manifest.engineId);
  }

  private async executeWaveWithConcurrency<T>(
    wave: readonly ExecutionPlanStep[],
    maxConcurrency: number,
    worker: (step: ExecutionPlanStep) => Promise<T>
  ): Promise<T[]> {
    const results: Array<T | undefined> = new Array(wave.length);
    let nextIndex = 0;
    const workerCount = Math.min(maxConcurrency, wave.length);

    const runWorker = async (): Promise<void> => {
      while (true) {
        const currentIndex = nextIndex;
        nextIndex += 1;
        if (currentIndex >= wave.length) {
          return;
        }
        results[currentIndex] = await worker(wave[currentIndex]);
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    return results as T[];
  }

  private async executeSingleStep(
    step: ExecutionPlanStep,
    request: AEIRequest,
    snapshot: StudentContextSnapshot,
    knowledge: KnowledgeSourceAdapter,
    permissions: readonly PermissionScope[],
    policy: OrchestratorPolicy,
    deadlineMs: number,
    waveSignal: AbortSignal,
    onFatalFailure: () => void
  ): Promise<SingleEngineExecutionOutcome> {
    const engineId = step.engineId;
    const engine = this.registry.get(engineId);
    const stepStartedAtMs = this.now();
    const stepStartedIso = new Date(stepStartedAtMs).toISOString();

    if (!engine) {
      const error: AEIError = {
        code: 'ENGINE_NOT_FOUND',
        message: `Engine "${engineId}" was unregistered before execution.`,
        source: engineId,
        recoverable: true,
      };
      return {
        step,
        result: {
          engineId,
          status: 'skipped',
          recommendations: [],
          reasoningSteps: [],
          confidence: 0,
          uncertainty: 1,
          durationMs: 0,
          error,
        },
        trace: {
          engineId,
          phase: 'execute',
          status: 'skipped',
          circuitState: CIRCUIT_STATES.CLOSED,
          relevanceScore: step.relevanceScore,
          startedAt: stepStartedIso,
          durationMs: 0,
          recommendationCount: 0,
          message: error.message,
        },
        error,
        circuitOpened: false,
      };
    }

    const slot = this.registry.acquireExecutionSlot(engineId, policy);
    if (!slot.available) {
      const error: AEIError = {
        code: 'CIRCUIT_OPEN',
        message: slot.reason ?? `Circuit breaker is "${slot.state}" for engine "${engineId}".`,
        source: engineId,
        recoverable: true,
      };
      return {
        step,
        result: {
          engineId,
          status: 'skipped',
          recommendations: [],
          reasoningSteps: [],
          confidence: 0,
          uncertainty: 1,
          durationMs: 0,
          error,
        },
        trace: {
          engineId,
          phase: 'execute',
          status: 'circuit_open',
          circuitState: slot.state,
          relevanceScore: step.relevanceScore,
          startedAt: stepStartedIso,
          durationMs: 0,
          recommendationCount: 0,
          message: error.message,
        },
        error,
        circuitOpened: false,
      };
    }

    const remainingBudgetMs = Math.max(1, deadlineMs - this.now());
    const effectiveTimeoutMs = Math.max(1, Math.min(step.timeoutMs, remainingBudgetMs));

    const engineAbort = new AbortController();
    let timedOut = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    const onWaveAbort = (): void => {
      engineAbort.abort(waveSignal.reason);
    };
    if (waveSignal.aborted) {
      engineAbort.abort(waveSignal.reason);
    } else {
      waveSignal.addEventListener('abort', onWaveAbort, { once: true });
    }

    const ctx: EngineExecutionContext = {
      request,
      snapshot,
      knowledge,
      permissions,
      signal: engineAbort.signal,
      budgetRemainingMs: effectiveTimeoutMs,
      emitEvent: this.eventBus
        ? async <TPayload>(topic: string, payload: TPayload, metadata?: MetadataMap) => {
            await this.eventBus!.emit(topic, engineId, payload, {
              correlationId: request.correlationId,
              metadata,
            });
          }
        : undefined,
    };

    try {
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timerId = setTimeout(() => {
          timedOut = true;
          const timeoutErr = new Error(
            `Engine "${engineId}" timed out after ${effectiveTimeoutMs}ms.`
          );
          engineAbort.abort(timeoutErr);
          reject(timeoutErr);
        }, effectiveTimeoutMs);
      });

      const rawResult = await Promise.race([engine.execute(ctx), timeoutPromise]);
      const durationMs = Math.max(0, this.now() - stepStartedAtMs);

      if (rawResult.status === 'error') {
        const execErr: AEIError = rawResult.error ?? {
          code: 'ENGINE_ERROR',
          message: `Engine "${engineId}" returned error status.`,
          source: engineId,
          recoverable: true,
        };
        const recorded = this.registry.recordExecution(
          engineId,
          {
            status: 'error',
            durationMs,
            qualityScore: 0,
            confidence: rawResult.confidence,
          },
          policy
        );
        onFatalFailure();
        return {
          step,
          result: { ...rawResult, durationMs },
          trace: {
            engineId,
            phase: 'execute',
            status: 'error',
            circuitState: recorded.circuitState,
            relevanceScore: step.relevanceScore,
            startedAt: stepStartedIso,
            durationMs,
            recommendationCount: rawResult.recommendations.length,
            message: execErr.message,
          },
          error: execErr,
          circuitOpened: recorded.circuitOpened,
        };
      }

      if (rawResult.status === 'skipped') {
        const recorded = this.registry.recordExecution(
          engineId,
          { status: 'skipped', durationMs },
          policy
        );
        return {
          step,
          result: { ...rawResult, durationMs },
          trace: {
            engineId,
            phase: 'execute',
            status: 'skipped',
            circuitState: recorded.circuitState,
            relevanceScore: step.relevanceScore,
            startedAt: stepStartedIso,
            durationMs,
            recommendationCount: 0,
          },
          circuitOpened: false,
        };
      }

      const qualityScore = computeQualitySignalFromResult(rawResult);
      const recorded = this.registry.recordExecution(
        engineId,
        {
          status: rawResult.status,
          durationMs,
          qualityScore,
          confidence: rawResult.confidence,
        },
        policy
      );

      return {
        step,
        result: { ...rawResult, durationMs },
        trace: {
          engineId,
          phase: 'execute',
          status: rawResult.status,
          circuitState: recorded.circuitState,
          relevanceScore: step.relevanceScore,
          startedAt: stepStartedIso,
          durationMs,
          recommendationCount: rawResult.recommendations.length,
        },
        circuitOpened: recorded.circuitOpened,
      };
    } catch (error) {
      const durationMs = Math.max(0, this.now() - stepStartedAtMs);
      const status = timedOut ? 'timeout' : 'error';
      const message = error instanceof Error ? error.message : String(error);
      const execErr: AEIError = {
        code: timedOut ? 'ENGINE_TIMEOUT' : 'ENGINE_EXCEPTION',
        message,
        source: engineId,
        recoverable: true,
      };

      const recorded = this.registry.recordExecution(
        engineId,
        {
          status,
          durationMs,
          qualityScore: 0,
          confidence: 0,
        },
        policy
      );
      onFatalFailure();

      return {
        step,
        result: {
          engineId,
          status: 'error',
          recommendations: [],
          reasoningSteps: [],
          confidence: 0,
          uncertainty: 1,
          durationMs,
          error: execErr,
        },
        trace: {
          engineId,
          phase: 'execute',
          status,
          circuitState: recorded.circuitState,
          relevanceScore: step.relevanceScore,
          startedAt: stepStartedIso,
          durationMs,
          recommendationCount: 0,
          message,
        },
        error: execErr,
        circuitOpened: recorded.circuitOpened,
      };
    } finally {
      if (timerId !== undefined) {
        clearTimeout(timerId);
      }
      waveSignal.removeEventListener('abort', onWaveAbort);
    }
  }

  private async emitLifecycleEvent<TPayload>(
    topic: string,
    correlationId: string,
    payload: TPayload
  ): Promise<void> {
    if (!this.eventBus) {
      return;
    }
    await this.eventBus.emit(topic, 'engine-orchestrator', payload, {
      correlationId,
    });
  }
}

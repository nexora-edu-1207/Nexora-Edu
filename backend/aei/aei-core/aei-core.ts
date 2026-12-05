/**
 * Nexora AEI — Component 1: AEI Core Coordinator
 *
 * Unifies all 6 AEI components into an end-to-end adaptive intelligence runtime:
 * - ContextManager (versioned learner context, live time decay, signal/feedback adaptation)
 * - KnowledgeLayer (federated adaptive knowledge graph & reinforcement)
 * - EngineOrchestrator (dynamic planning, bounded parallel waves, circuit breakers, merging)
 * - EvaluationGovernance (permissions, pre/post policies, PII redaction, quality metrics, audit trail)
 * - Personalizer (dynamic context-aware re-ranking & exploration/exploitation balance)
 * - AEIEventBus (typed async lifecycle telemetry)
 */

import { randomUUID } from 'node:crypto';
import { ContextManager } from '../context-manager/index.ts';
import type {
  ContextManagerOptions,
  ContextSeedOptions,
  FeedbackIngestionResult,
  FeedbackProcessorOptions,
  SignalIngestionResult,
  SignalProcessorOptions,
  TimeDecayOptions,
} from '../context-manager/index.ts';
import { EngineOrchestrator } from '../engine-orchestrator/index.ts';
import type {
  EngineCircuitSnapshot,
  EngineOrchestratorOptions,
  OrchestrateOptions,
  OrchestrationResult,
  RegisterEngineOptions,
} from '../engine-orchestrator/index.ts';
import { EvaluationGovernance } from '../evaluation-governance/index.ts';
import type {
  CalibrationObservation,
  EvaluationGovernanceOptions,
  PreExecutionEvaluationOptions,
} from '../evaluation-governance/index.ts';
import {
  AEI_MESSAGE_KINDS,
  AEIEventBus,
  GOVERNANCE_DECISIONS,
  clampUnit,
} from '../intelligence-interface/index.ts';
import type {
  AdaptationReport,
  AdaptiveRecommendation,
  AEIError,
  AEIRequest,
  AEIResponse,
  AuditLogEntry,
  ContextDelta,
  EnginePerformanceStats,
  ExecutionPlan,
  FeedbackEvent,
  IntelligenceEngine,
  KnowledgeGraphStats,
  KnowledgeMatch,
  KnowledgeQuery,
  KnowledgeSourceAdapter,
  OrchestratorPolicy,
  PermissionScope,
  QualityMetrics,
  ReasoningStep,
  StudentContextSnapshot,
  UnitInterval,
  WeightMap,
} from '../intelligence-interface/index.ts';
import { AdaptiveKnowledgeGraph, KnowledgeLayer } from '../knowledge-layer/index.ts';
import type {
  KnowledgeLayerOptions,
  ReinforcementReport,
} from '../knowledge-layer/index.ts';
import { personalizeRecommendations } from './personalizer.ts';
import type { PersonalizationOptions, PersonalizationResult } from './personalizer.ts';

export const AEI_CORE_EVENT_TOPICS = {
  REQUEST_BLOCKED: 'aei.request.blocked',
  RESPONSE_COMPLETED: 'aei.response.completed',
  SIGNAL_PROCESSED: 'aei.signal.processed',
  FEEDBACK_RECORDED: 'aei.feedback.recorded',
} as const;

export interface AEICoreOptions {
  readonly sourceId?: string;
  readonly eventBus?: AEIEventBus;
  readonly contextManager?: ContextManager;
  readonly contextManagerOptions?: ContextManagerOptions;
  readonly knowledgeLayer?: KnowledgeLayer;
  readonly knowledgeLayerOptions?: KnowledgeLayerOptions;
  readonly knowledgeAdapters?: readonly KnowledgeSourceAdapter[];
  readonly orchestrator?: EngineOrchestrator;
  readonly orchestratorOptions?: EngineOrchestratorOptions;
  readonly governance?: EvaluationGovernance;
  readonly governanceOptions?: EvaluationGovernanceOptions;
  readonly defaultPermissions?: readonly PermissionScope[];
  readonly allowKnowledgeSynthesis?: boolean;
  readonly minDeltaConfidence?: UnitInterval;
  readonly defaultPersonalizationOptions?: PersonalizationOptions;
  readonly maxTrackedRecommendations?: number;
  readonly now?: () => number;
}

export interface ProcessRequestOptions {
  readonly contextSeed?: ContextSeedOptions;
  readonly applyTimeDecay?: boolean;
  readonly decayOptions?: TimeDecayOptions;
  readonly permissions?: readonly PermissionScope[];
  readonly preExecutionGovernanceOptions?: PreExecutionEvaluationOptions;
  readonly orchestrateOptions?: OrchestrateOptions;
  readonly allowKnowledgeSynthesis?: boolean;
  readonly personalizationOptions?: PersonalizationOptions;
  readonly applyProposedDeltas?: boolean;
  readonly minDeltaConfidence?: UnitInterval;
  readonly evaluateQuality?: boolean;
}

export interface AEICoreResponse extends AEIResponse {
  readonly qualityMetrics?: QualityMetrics;
  readonly auditEntries?: readonly AuditLogEntry[];
  readonly executionPlan?: ExecutionPlan;
  readonly personalization?: PersonalizationResult;
}

export interface RecordFeedbackOptions {
  readonly feedbackProcessorOptions?: FeedbackProcessorOptions;
  readonly knowledgeReinforcementScale?: number;
  readonly predictedConfidence?: UnitInterval;
  readonly correlationId?: string;
}

export interface FeedbackLoopResult {
  readonly context: FeedbackIngestionResult;
  readonly knowledgeReports: readonly ReinforcementReport[];
  readonly governance: {
    readonly observation: CalibrationObservation;
    readonly auditEntry: AuditLogEntry;
  };
  readonly enrichedFeedback: FeedbackEvent;
}

export interface AEIDiagnostics {
  readonly timestamp: string;
  readonly context: {
    readonly trackedLearnersCount: number;
    readonly totalSignalsProcessed: number;
    readonly totalFeedbackProcessed: number;
  };
  readonly knowledge: {
    readonly adapterCount: number;
    readonly adapterIds: readonly string[];
    readonly stats: KnowledgeGraphStats;
  };
  readonly orchestrator: {
    readonly registeredEngineCount: number;
    readonly engineIds: readonly string[];
    readonly policy: OrchestratorPolicy;
    readonly engineStats: Readonly<Record<string, EnginePerformanceStats>>;
    readonly circuits: Readonly<Record<string, EngineCircuitSnapshot>>;
    readonly adaptiveWeights: Readonly<Record<string, number>>;
  };
  readonly governance: {
    readonly ruleCount: number;
    readonly enabledRuleIds: readonly string[];
    readonly evaluatorIds: readonly string[];
    readonly auditEntryCount: number;
  };
}

interface TrackedRecommendationRecord {
  readonly recommendationId: string;
  readonly requestId: string;
  readonly learnerId: string;
  readonly engineId: string;
  readonly confidence: UnitInterval;
  readonly tags: readonly string[];
  readonly preferenceAlignment: WeightMap;
  readonly knowledgeNodeIds: readonly string[];
}

interface TrackedRequestRecord {
  readonly requestId: string;
  readonly correlationId: string;
  readonly learnerId: string;
  readonly confidence: UnitInterval;
  readonly contributingEngineIds: readonly string[];
}

const DEFAULT_PERMISSIONS: readonly PermissionScope[] = [
  {
    scope: '*',
    actions: ['read', 'write', 'execute', 'emit'],
  },
];

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function setBounded<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (maxSize <= 0) {
    return;
  }
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    map.delete(oldestKey);
  }
}

function computeAggregateMetrics(
  recommendations: readonly AdaptiveRecommendation[],
  fallbackConfidence: UnitInterval,
  fallbackUncertainty: UnitInterval
): { readonly confidence: UnitInterval; readonly uncertainty: UnitInterval } {
  if (recommendations.length === 0) {
    return {
      confidence: clampUnit(fallbackConfidence),
      uncertainty: clampUnit(fallbackUncertainty),
    };
  }
  let weightSum = 0;
  let confSum = 0;
  let uncSum = 0;
  for (const rec of recommendations) {
    const w = Math.max(0.05, clampUnit(rec.score, 0.5));
    weightSum += w;
    confSum += clampUnit(rec.confidence, 0.5) * w;
    uncSum += clampUnit(rec.uncertainty, 0.5) * w;
  }
  return {
    confidence: clampUnit(confSum / weightSum),
    uncertainty: clampUnit(uncSum / weightSum),
  };
}

function buildOpenEndedKnowledgeQuery(
  request: AEIRequest,
  snapshot: StudentContextSnapshot
): KnowledgeQuery {
  const textParts = [
    request.intent.goal,
    request.intent.action.replace(/[._-]+/g, ' '),
    ...request.intent.domains,
  ].filter((part): part is string => typeof part === 'string' && part.trim().length > 0);

  const preferredTagSet = new Set<string>();
  for (const domain of request.intent.domains) {
    if (domain.trim().length > 0) {
      preferredTagSet.add(domain.trim());
    }
  }
  for (const tag of snapshot.profile.tags) {
    if (tag.trim().length > 0) {
      preferredTagSet.add(tag.trim());
    }
  }
  for (const [topic, score] of Object.entries(snapshot.profile.interestScores)) {
    if (topic.trim().length > 0 && score >= 0.25) {
      preferredTagSet.add(topic.trim());
    }
  }
  for (const obj of snapshot.profile.objectives) {
    for (const tag of obj.tags ?? []) {
      if (tag.trim().length > 0) {
        preferredTagSet.add(tag.trim());
      }
    }
  }

  const targetWeights: Record<string, number> = {
    ...snapshot.profile.preferences.weights,
  };
  for (const [key, score] of Object.entries(snapshot.profile.interestScores)) {
    targetWeights[key] = Math.max(targetWeights[key] ?? 0, clampUnit(score));
  }
  if (request.intent.facetWeights) {
    for (const [facet, weight] of Object.entries(request.intent.facetWeights)) {
      if (typeof weight === 'number' && Number.isFinite(weight) && weight > 0) {
        targetWeights[facet] = Math.max(targetWeights[facet] ?? 0, weight);
      }
    }
  }

  return {
    queryId: `synth-${request.requestId}`,
    ...(textParts.length > 0 ? { text: textParts.join(' ') } : {}),
    ...(preferredTagSet.size > 0 ? { preferredTags: Array.from(preferredTagSet) } : {}),
    ...(Object.keys(targetWeights).length > 0 ? { targetWeights } : {}),
    constraints: request.constraints ?? snapshot.constraints,
    limit: request.maxRecommendations ?? 10,
  };
}

function synthesizeRecommendationsFromKnowledge(
  request: AEIRequest,
  matches: readonly KnowledgeMatch[]
): {
  readonly recommendations: readonly AdaptiveRecommendation[];
  readonly reasoningTrace: readonly ReasoningStep[];
  readonly confidence: UnitInterval;
  readonly uncertainty: UnitInterval;
} {
  if (matches.length === 0) {
    return {
      recommendations: [],
      reasoningTrace: [],
      confidence: 0.2,
      uncertainty: 0.85,
    };
  }

  const engineId = 'aei.knowledge-synthesis';
  const recommendations: AdaptiveRecommendation[] = matches.map((match, idx) => {
    const node = match.node;
    const confidence = clampUnit(match.confidence * 0.85);
    const uncertainty = clampUnit(Math.min(0.85, 1 - confidence * 0.75));
    return {
      recommendationId: `krec-${request.requestId}-${idx + 1}`,
      engineId,
      kind: node.kind,
      title: node.title,
      description: node.summary ?? node.title,
      score: clampUnit(match.score),
      confidence,
      uncertainty,
      tags: [...node.tags],
      preferenceAlignment: { ...node.weights },
      knowledgeNodeIds: [node.id],
      rationale:
        match.rationale ??
        `Synthesized from KnowledgeLayer node "${node.id}" (score=${match.score.toFixed(2)}).`,
      metadata: {
        synthesizedFromKnowledge: true,
        sourceId: node.sourceId,
        matchedTags: [...match.matchedTags],
        ...(Object.keys(node.attributes).length > 0 ? { ...node.attributes } : {}),
      },
    };
  });

  const agg = computeAggregateMetrics(recommendations, 0.5, 0.5);
  const step: ReasoningStep = {
    stepId: randomUUID(),
    engineId,
    order: 1,
    operation: 'knowledge.open_ended_synthesis',
    summary: `Synthesized ${recommendations.length} candidate(s) from KnowledgeLayer for intent "${request.intent.action}".`,
    inputsUsed: [
      `intent:${request.intent.action}`,
      ...request.intent.domains.map((d) => `domain:${d}`),
    ],
    evidenceIds: matches.map((m) => m.node.id),
    confidence: agg.confidence,
  };

  return {
    recommendations,
    reasoningTrace: [step],
    confidence: agg.confidence,
    uncertainty: agg.uncertainty,
  };
}

export class AEICore {
  readonly sourceId: string;
  readonly eventBus: AEIEventBus;
  readonly contextManager: ContextManager;
  readonly knowledgeLayer: KnowledgeLayer;
  readonly orchestrator: EngineOrchestrator;
  readonly governance: EvaluationGovernance;

  private readonly defaultPermissions: readonly PermissionScope[];
  private readonly allowKnowledgeSynthesis: boolean;
  private readonly minDeltaConfidence: UnitInterval;
  private readonly defaultPersonalizationOptions: PersonalizationOptions;
  private readonly maxTrackedRecommendations: number;
  private readonly now: () => number;

  private readonly trackedRecommendations: Map<string, TrackedRecommendationRecord> = new Map();
  private readonly trackedRequests: Map<string, TrackedRequestRecord> = new Map();
  private readonly knownLearnerIds: Set<string> = new Set();
  private totalSignalsProcessed = 0;
  private totalFeedbackProcessed = 0;

  constructor(options: AEICoreOptions = {}) {
    this.sourceId = isNonEmptyString(options.sourceId) ? options.sourceId.trim() : 'aei.core';
    this.now = options.now ?? (() => Date.now());
    this.eventBus = options.eventBus ?? new AEIEventBus();

    this.contextManager =
      options.contextManager ??
      new ContextManager({
        eventBus: this.eventBus,
        ...options.contextManagerOptions,
      });

    if (options.knowledgeLayer) {
      this.knowledgeLayer = options.knowledgeLayer;
      for (const adapter of options.knowledgeAdapters ?? []) {
        this.knowledgeLayer.registerAdapter(adapter);
      }
    } else {
      const providedAdapters = [
        ...(options.knowledgeLayerOptions?.adapters ?? []),
        ...(options.knowledgeAdapters ?? []),
      ];
      const adapters =
        providedAdapters.length > 0 ? providedAdapters : [new AdaptiveKnowledgeGraph()];
      this.knowledgeLayer = new KnowledgeLayer({
        eventBus: this.eventBus,
        ...options.knowledgeLayerOptions,
        adapters,
      });
    }

    this.orchestrator =
      options.orchestrator ??
      new EngineOrchestrator({
        eventBus: this.eventBus,
        now: this.now,
        ...options.orchestratorOptions,
      });

    this.governance =
      options.governance ??
      new EvaluationGovernance({
        eventBus: this.eventBus,
        ...options.governanceOptions,
      });

    this.defaultPermissions = options.defaultPermissions ?? DEFAULT_PERMISSIONS;
    this.allowKnowledgeSynthesis = options.allowKnowledgeSynthesis ?? false;
    this.minDeltaConfidence = clampUnit(options.minDeltaConfidence ?? 0.2);
    this.defaultPersonalizationOptions = options.defaultPersonalizationOptions ?? {};
    this.maxTrackedRecommendations = options.maxTrackedRecommendations ?? 1000;
  }

  registerEngine(engine: IntelligenceEngine, options?: RegisterEngineOptions): void {
    this.orchestrator.registerEngine(engine, options);
  }

  unregisterEngine(engineId: string): boolean {
    return this.orchestrator.unregisterEngine(engineId);
  }

  /**
   * Executes the full 6-component AEI lifecycle for an AEIRequest:
   * context load + live decay -> pre-execution governance -> orchestration (+ optional
   * open-ended KnowledgeLayer synthesis) -> personalization + delta application ->
   * post-execution governance + quality evaluation -> event emission.
   */
  async process(
    request: AEIRequest,
    options: ProcessRequestOptions = {}
  ): Promise<AEICoreResponse> {
    if (!request || !isNonEmptyString(request.requestId)) {
      throw new TypeError('AEICore.process requires an AEIRequest with a non-empty requestId.');
    }
    if (!isNonEmptyString(request.learnerId)) {
      throw new TypeError('AEICore.process requires an AEIRequest with a non-empty learnerId.');
    }

    const startedMs = this.now();
    this.knownLearnerIds.add(request.learnerId);

    // 1. Ensure/load learner context + live time-decay projection
    const persistedBefore = await this.contextManager.getOrCreateContext(
      request.learnerId,
      options.contextSeed
    );
    const liveSnapshot =
      (await this.contextManager.getSnapshot(request.learnerId, {
        applyDecay: options.applyTimeDecay ?? true,
        decayOptions: options.decayOptions,
      })) ?? persistedBefore;

    // 2. Pre-execution governance check
    const permissions = options.permissions ?? this.defaultPermissions;
    const preEval = await this.governance.evaluatePreExecution(
      request,
      liveSnapshot,
      permissions,
      options.preExecutionGovernanceOptions
    );

    if (preEval.verdict.decision === GOVERNANCE_DECISIONS.DENY || !preEval.verdict.passed) {
      await this.emitEvent(
        AEI_CORE_EVENT_TOPICS.REQUEST_BLOCKED,
        request.correlationId,
        {
          requestId: request.requestId,
          learnerId: request.learnerId,
          phase: 'pre',
          verdict: preEval.verdict,
          auditEntry: preEval.auditEntry,
        }
      );

      return {
        responseId: randomUUID(),
        requestId: request.requestId,
        correlationId: request.correlationId,
        learnerId: request.learnerId,
        status: 'blocked',
        recommendations: [],
        reasoningTrace: [],
        governanceVerdict: preEval.verdict,
        confidence: 0,
        uncertainty: 1,
        durationMs: Math.max(0, this.now() - startedMs),
        timestamp: new Date(this.now()).toISOString(),
        auditEntries: [preEval.auditEntry],
        metadata: {
          blockedPhase: 'pre',
          auditId: preEval.auditEntry.auditId,
        },
      };
    }

    // 3. Engine orchestration (+ optional open-ended KnowledgeLayer synthesis)
    const orchestration: OrchestrationResult = await this.orchestrator.orchestrate(
      request,
      liveSnapshot,
      this.knowledgeLayer,
      {
        permissions,
        ...options.orchestrateOptions,
      }
    );

    let candidateRecs: readonly AdaptiveRecommendation[] = orchestration.recommendations;
    let combinedTrace: readonly ReasoningStep[] = orchestration.reasoningTrace;
    let fallbackConfidence = orchestration.confidence;
    let fallbackUncertainty = orchestration.uncertainty;
    let synthesizedFromKnowledge = false;

    const allowSynthesis = options.allowKnowledgeSynthesis ?? this.allowKnowledgeSynthesis;
    if (orchestration.plan.selectedEngines.length === 0 && allowSynthesis) {
      const kQuery = buildOpenEndedKnowledgeQuery(request, liveSnapshot);
      const matches = await this.knowledgeLayer.query(kQuery);
      if (matches.length > 0) {
        const synthesized = synthesizeRecommendationsFromKnowledge(request, matches);
        candidateRecs = synthesized.recommendations;
        combinedTrace = [...combinedTrace, ...synthesized.reasoningTrace];
        fallbackConfidence = synthesized.confidence;
        fallbackUncertainty = synthesized.uncertainty;
        synthesizedFromKnowledge = true;
      }
    }

    // 4. Context-aware personalization & re-ranking + accepted ContextDeltas
    const personalization = personalizeRecommendations(candidateRecs, liveSnapshot, {
      ...this.defaultPersonalizationOptions,
      ...options.personalizationOptions,
      request,
    });

    const rankedRecommendations =
      request.maxRecommendations !== undefined && request.maxRecommendations >= 0
        ? personalization.recommendations.slice(0, request.maxRecommendations)
        : personalization.recommendations;

    const minDeltaConfidence = clampUnit(
      options.minDeltaConfidence ?? this.minDeltaConfidence
    );
    const appliedDeltas: ContextDelta[] = [];
    let currentPersisted = persistedBefore;

    if (options.applyProposedDeltas !== false && orchestration.proposedDeltas.length > 0) {
      for (const delta of orchestration.proposedDeltas) {
        if (delta.learnerId !== request.learnerId) {
          continue;
        }
        if (!Number.isFinite(delta.confidence) || delta.confidence < minDeltaConfidence) {
          continue;
        }
        if (
          delta.baseVersion !== undefined &&
          delta.baseVersion !== persistedBefore.version
        ) {
          continue;
        }
        const normalizedDelta: ContextDelta = {
          ...delta,
          baseVersion: currentPersisted.version,
        };
        currentPersisted = await this.contextManager.applyDelta(normalizedDelta);
        appliedDeltas.push(normalizedDelta);
      }
    }

    const adaptation: AdaptationReport = this.contextManager.getAdaptationSummary(
      liveSnapshot,
      currentPersisted,
      appliedDeltas
    );

    const contributingEngineIds = Array.from(
      new Set([
        ...orchestration.plan.selectedEngines.map((s) => s.engineId),
        ...rankedRecommendations.map((r) => r.engineId),
      ])
    );

    // 5. Post-execution governance evaluation + QualityMetrics
    const postEval = await this.governance.evaluatePostExecution({
      request,
      snapshot: currentPersisted,
      recommendations: rankedRecommendations,
      trace: combinedTrace,
      knowledge: this.knowledgeLayer,
      latencyMs: Math.max(0, this.now() - startedMs),
      adaptation,
      previousSnapshot: liveSnapshot,
      engineIds: contributingEngineIds,
      evaluateQuality: options.evaluateQuality ?? true,
    });

    const auditEntries: readonly AuditLogEntry[] = [preEval.auditEntry, postEval.auditEntry];
    const durationMs = Math.max(0, this.now() - startedMs);

    if (postEval.verdict.decision === GOVERNANCE_DECISIONS.DENY || !postEval.verdict.passed) {
      await this.emitEvent(
        AEI_CORE_EVENT_TOPICS.REQUEST_BLOCKED,
        request.correlationId,
        {
          requestId: request.requestId,
          learnerId: request.learnerId,
          phase: 'post',
          verdict: postEval.verdict,
          auditEntry: postEval.auditEntry,
        }
      );

      return {
        responseId: randomUUID(),
        requestId: request.requestId,
        correlationId: request.correlationId,
        learnerId: request.learnerId,
        status: 'blocked',
        recommendations: [],
        reasoningTrace: postEval.trace,
        adaptation,
        governanceVerdict: postEval.verdict,
        executionTrace: orchestration.executionTrace,
        confidence: 0,
        uncertainty: 1,
        durationMs,
        ...(orchestration.errors ? { errors: orchestration.errors } : {}),
        timestamp: new Date(this.now()).toISOString(),
        ...(postEval.qualityMetrics ? { qualityMetrics: postEval.qualityMetrics } : {}),
        auditEntries,
        executionPlan: orchestration.plan,
        personalization,
        metadata: {
          blockedPhase: 'post',
          auditId: postEval.auditEntry.auditId,
        },
      };
    }

    const finalRecommendations = postEval.recommendations;
    const aggMetrics = computeAggregateMetrics(
      finalRecommendations,
      fallbackConfidence,
      fallbackUncertainty
    );

    const responseId = randomUUID();
    for (const rec of finalRecommendations) {
      setBounded(
        this.trackedRecommendations,
        rec.recommendationId,
        {
          recommendationId: rec.recommendationId,
          requestId: request.requestId,
          learnerId: request.learnerId,
          engineId: rec.engineId,
          confidence: rec.confidence,
          tags: [...rec.tags],
          preferenceAlignment: { ...rec.preferenceAlignment },
          knowledgeNodeIds: [...(rec.knowledgeNodeIds ?? [])],
        },
        this.maxTrackedRecommendations
      );
    }
    setBounded(
      this.trackedRequests,
      request.requestId,
      {
        requestId: request.requestId,
        correlationId: request.correlationId,
        learnerId: request.learnerId,
        confidence: aggMetrics.confidence,
        contributingEngineIds,
      },
      this.maxTrackedRecommendations
    );

    let status: AEIResponse['status'] = orchestration.status;
    if (orchestration.status === 'error' && finalRecommendations.length === 0) {
      status = 'error';
    } else if (synthesizedFromKnowledge && (orchestration.errors?.length ?? 0) === 0) {
      status = 'ok';
    }

    await this.emitEvent(
      AEI_CORE_EVENT_TOPICS.RESPONSE_COMPLETED,
      request.correlationId,
      {
        responseId,
        requestId: request.requestId,
        learnerId: request.learnerId,
        status,
        recommendationCount: finalRecommendations.length,
        governanceDecision: postEval.verdict.decision,
        synthesizedFromKnowledge,
        ...(postEval.qualityMetrics ? { qualityMetrics: postEval.qualityMetrics } : {}),
        durationMs,
      }
    );

    return {
      responseId,
      requestId: request.requestId,
      correlationId: request.correlationId,
      learnerId: request.learnerId,
      status,
      recommendations: finalRecommendations,
      reasoningTrace: postEval.trace,
      adaptation,
      governanceVerdict: postEval.verdict,
      executionTrace: orchestration.executionTrace,
      confidence: aggMetrics.confidence,
      uncertainty: aggMetrics.uncertainty,
      durationMs,
      ...(orchestration.errors ? { errors: orchestration.errors } : {}),
      timestamp: new Date(this.now()).toISOString(),
      ...(postEval.qualityMetrics ? { qualityMetrics: postEval.qualityMetrics } : {}),
      auditEntries,
      executionPlan: orchestration.plan,
      personalization,
      metadata: {
        synthesizedFromKnowledge,
        governanceModified: postEval.modified,
        filteredByConstraintsCount: personalization.filteredRecommendations.length,
      },
    };
  }

  /**
   * Ingests a LearningSignal into ContextManager and emits `aei.signal.processed`.
   */
  async ingestSignal(
    signal: Parameters<ContextManager['ingestSignal']>[0],
    options?: SignalProcessorOptions
  ): Promise<SignalIngestionResult> {
    this.knownLearnerIds.add(signal.learnerId);
    const result = await this.contextManager.ingestSignal(signal, options);
    this.totalSignalsProcessed += 1;

    await this.emitEvent(
      AEI_CORE_EVENT_TOPICS.SIGNAL_PROCESSED,
      signal.signalId,
      {
        learnerId: signal.learnerId,
        signalId: signal.signalId,
        kind: signal.kind,
        snapshotVersion: result.snapshot.version,
        driftDetected: result.drift.driftDetected,
        uncertainty: result.snapshot.profile.preferences.uncertainty,
      }
    );

    return result;
  }

  /**
   * Executes closed-loop multi-layer adaptation across ContextManager,
   * EngineOrchestrator, KnowledgeLayer, and EvaluationGovernance.
   */
  async recordFeedback(
    feedback: FeedbackEvent,
    options: RecordFeedbackOptions = {}
  ): Promise<FeedbackLoopResult> {
    this.knownLearnerIds.add(feedback.learnerId);
    this.totalFeedbackProcessed += 1;

    const trackedRec = feedback.recommendationId
      ? this.trackedRecommendations.get(feedback.recommendationId)
      : undefined;
    const trackedReq = this.trackedRequests.get(feedback.requestId);

    const resolvedEngineId = feedback.engineId ?? trackedRec?.engineId;
    const existingTags = readStringArray(feedback.metadata?.tags);
    const existingContributing = readStringArray(feedback.metadata?.contributingEngineIds);
    const existingPrefAlign = feedback.metadata?.preferenceAlignment;

    const enrichedMetadata = {
      ...(trackedRec && existingTags.length === 0 && trackedRec.tags.length > 0
        ? { tags: [...trackedRec.tags] }
        : {}),
      ...(trackedRec &&
      existingPrefAlign === undefined &&
      Object.keys(trackedRec.preferenceAlignment).length > 0
        ? { preferenceAlignment: { ...trackedRec.preferenceAlignment } }
        : {}),
      ...(trackedReq &&
      existingContributing.length === 0 &&
      trackedReq.contributingEngineIds.length > 0
        ? { contributingEngineIds: [...trackedReq.contributingEngineIds] }
        : {}),
      ...(feedback.metadata ?? {}),
    };

    const enrichedFeedback: FeedbackEvent = {
      ...feedback,
      ...(resolvedEngineId !== undefined ? { engineId: resolvedEngineId } : {}),
      ...(Object.keys(enrichedMetadata).length > 0 ? { metadata: enrichedMetadata } : {}),
    };

    // 1. Update learner ContextManager (weights, interests, mastery, uncertainty)
    const contextResult = await this.contextManager.ingestFeedback(
      enrichedFeedback,
      options.feedbackProcessorOptions
    );

    // 2. Update EngineOrchestrator routing weights & notify engine.onFeedback
    await this.orchestrator.recordFeedback(enrichedFeedback, contextResult.snapshot);

    // 3. Reinforce KnowledgeLayer nodes/edges linked to the recommendation
    const explicitNodeIds = readStringArray(feedback.metadata?.knowledgeNodeIds);
    const nodeIds = Array.from(
      new Set([...(trackedRec?.knowledgeNodeIds ?? []), ...explicitNodeIds])
    );
    const edgeIds = readStringArray(feedback.metadata?.knowledgeEdgeIds);

    let knowledgeReports: readonly ReinforcementReport[] = [];
    if (nodeIds.length > 0 || edgeIds.length > 0) {
      const scale = options.knowledgeReinforcementScale ?? 0.12;
      const reinforcementDelta = contextResult.processed.normalizedValence * scale;
      knowledgeReports = await this.knowledgeLayer.reinforceKnowledge(
        nodeIds,
        edgeIds,
        reinforcementDelta,
        `Closed-loop feedback "${feedback.kind}" (${feedback.feedbackId})`,
        {
          targetWeights: contextResult.snapshot.profile.preferences.weights,
        }
      );
    }

    // 4. Record calibration observation in EvaluationGovernance
    const predictedConfidence =
      options.predictedConfidence ?? trackedRec?.confidence ?? trackedReq?.confidence;
    const correlationId =
      options.correlationId ?? trackedReq?.correlationId ?? feedback.requestId;
    const governanceResult = await this.governance.recordFeedback(
      enrichedFeedback,
      predictedConfidence,
      correlationId
    );

    await this.emitEvent(
      AEI_CORE_EVENT_TOPICS.FEEDBACK_RECORDED,
      correlationId,
      {
        feedbackId: feedback.feedbackId,
        learnerId: feedback.learnerId,
        requestId: feedback.requestId,
        recommendationId: feedback.recommendationId,
        engineId: resolvedEngineId,
        normalizedValence: contextResult.processed.normalizedValence,
        reinforcedNodeCount: nodeIds.length,
        calibrationObservation: governanceResult.observation,
      }
    );

    return {
      context: contextResult,
      knowledgeReports,
      governance: governanceResult,
      enrichedFeedback,
    };
  }

  /**
   * Returns aggregated live diagnostics across all AEI subsystems without leaking raw PII.
   */
  async getDiagnostics(): Promise<AEIDiagnostics> {
    const knowledgeStats = await this.knowledgeLayer.getStats();
    const adapters = this.knowledgeLayer.listAdapters();
    const engines = this.orchestrator.listEngines();
    const engineIds = engines.map((e) => e.manifest.engineId);

    const circuits: Record<string, EngineCircuitSnapshot> = {};
    const adaptiveWeights: Record<string, number> = {};
    for (const id of engineIds) {
      const snap = this.orchestrator.getCircuitSnapshot(id);
      if (snap) {
        circuits[id] = snap;
      }
      adaptiveWeights[id] = this.orchestrator.getAdaptiveWeight(id);
    }

    const allRules = this.governance.policyEngine.listRules();
    const enabledRules = this.governance.policyEngine.listRules({ enabled: true });

    return {
      timestamp: new Date(this.now()).toISOString(),
      context: {
        trackedLearnersCount: this.knownLearnerIds.size,
        totalSignalsProcessed: this.totalSignalsProcessed,
        totalFeedbackProcessed: this.totalFeedbackProcessed,
      },
      knowledge: {
        adapterCount: adapters.length,
        adapterIds: adapters.map((a) => a.sourceId),
        stats: knowledgeStats,
      },
      orchestrator: {
        registeredEngineCount: engines.length,
        engineIds,
        policy: this.orchestrator.getPolicy(),
        engineStats: this.orchestrator.getAllStats(),
        circuits,
        adaptiveWeights,
      },
      governance: {
        ruleCount: allRules.length,
        enabledRuleIds: enabledRules.map((r) => r.ruleId),
        evaluatorIds: this.governance.policyEngine.listEvaluatorIds(),
        auditEntryCount: this.governance.auditTrail.count(),
      },
    };
  }

  private async emitEvent<TPayload>(
    topic: string,
    correlationId: string,
    payload: TPayload
  ): Promise<void> {
    await this.eventBus.emit(topic, this.sourceId, payload, {
      kind: AEI_MESSAGE_KINDS.EVENT,
      correlationId,
    });
  }
}

export function createAEI(options: AEICoreOptions = {}): AEICore {
  return new AEICore(options);
}

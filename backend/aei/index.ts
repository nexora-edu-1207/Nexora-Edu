/**
 * Nexora AEI — Top-Level Architecture Barrel Exports
 *
 * Exposes all 6 foundational AEI components without symbol collisions:
 * 1. intelligence-interface
 * 2. context-manager
 * 3. knowledge-layer
 * 4. engine-orchestrator
 * 5. evaluation-governance
 * 6. aei-core
 */

// ---------------------------------------------------------------------------
// 1. Intelligence Interface
// ---------------------------------------------------------------------------
export {
  AEI_MESSAGE_KINDS,
  AEI_PROTOCOL_VERSION,
  AEIEventBus,
  CIRCUIT_STATES,
  CONSTRAINT_OPERATORS,
  GOVERNANCE_DECISIONS,
  clampUnit,
  createEnvelope,
  matchesPattern,
  negotiateCapabilities,
  normalizeWeights,
  validateEnvelope,
} from './intelligence-interface/index.ts';

export type {
  AdaptationReport,
  AdaptiveRecommendation,
  AEIError,
  AEIEventBusOptions,
  AEIEventHandler,
  AEIIntent,
  AEIListenerErrorContext,
  AEIMessageEnvelope,
  AEIMessageKind,
  AEIPublishFailure,
  AEIPublishReport,
  AEIRequest,
  AEIResponse,
  AEISubscription,
  AEISubscriptionOptions,
  AEISubscriptionReplayOptions,
  AuditLogEntry,
  CapabilityMatch,
  CapabilityNegotiationOptions,
  CapabilityNegotiationResult,
  CircuitState,
  ConstraintOperator,
  ConstraintRule,
  ConstraintSet,
  ContextDelta,
  ContextPersistenceAdapter,
  ContextQueryOptions,
  CreateEnvelopeInput,
  DynamicPreferenceWeights,
  EngineCapability,
  EngineExecutionContext,
  EngineManifest,
  EnginePerformanceStats,
  EngineResult,
  EnvelopeValidationResult,
  ExecutionPlan,
  ExecutionPlanStep,
  ExecutionTraceEntry,
  FeedbackEvent,
  GovernanceDecision,
  GovernanceFinding,
  GovernanceRule,
  GovernanceVerdict,
  IntelligenceEngine,
  KnowledgeEdge,
  KnowledgeGraphStats,
  KnowledgeMatch,
  KnowledgeNeighbor,
  KnowledgeNeighborOptions,
  KnowledgeNode,
  KnowledgeQuery,
  KnowledgeSourceAdapter,
  LearnerObjective,
  LearnerProfile,
  LearningSignal,
  MetadataMap,
  NormalizeWeightsOptions,
  OrchestratorPolicy,
  PermissionScope,
  QualityMetrics,
  ReasoningStep,
  RejectedEngine,
  SkippedEnginePlanEntry,
  StudentContextSnapshot,
  TagScoreMap,
  UnitInterval,
  WeightMap,
} from './intelligence-interface/index.ts';

// ---------------------------------------------------------------------------
// 2. Context Manager
// ---------------------------------------------------------------------------
export {
  CONTEXT_EVENT_TOPICS,
  ContextManager,
  ContextVersionConflictError,
  InMemoryContextPersistenceAdapter,
  applyTimeDecay,
  applyTimeDecayToSnapshot,
  evaluateConstraints,
  processFeedbackEvent,
  processLearningSignal,
} from './context-manager/index.ts';

export type {
  CalibratedContextDelta,
  ConstraintEvaluationOptions,
  ConstraintEvaluationResult,
  ConstraintRuleResult,
  ContextDriftReport,
  ContextManagerOptions,
  ContextSeedOptions,
  CustomConstraintPredicate,
  DriftDetectionOptions,
  FeedbackIngestionResult,
  FeedbackProcessorOptions,
  GetSnapshotOptions,
  InMemoryContextAdapterOptions,
  ProcessedFeedbackResult,
  ProcessedSignalResult,
  SignalIngestionResult,
  SignalKindProfile,
  SignalProcessorOptions,
  TimeDecayOptions,
} from './context-manager/index.ts';

// ---------------------------------------------------------------------------
// 3. Knowledge Layer
// ---------------------------------------------------------------------------
export {
  AdaptiveKnowledgeGraph,
  KNOWLEDGE_SNAPSHOT_SCHEMA_VERSION,
  KnowledgeLayer,
  exportGraphSnapshot,
  importGraphSnapshot,
  ingestRecords,
  mapRecordsToEdges,
  mapRecordsToNodes,
} from './knowledge-layer/index.ts';

export type {
  AdaptiveKnowledgeGraphOptions,
  CustomConstraintEvaluator,
  DerivedEdgeConfig,
  EdgeMappingConfig,
  FieldAccessor,
  FindPathsOptions,
  ImportSnapshotOptions,
  ImportSnapshotResult,
  IngestRecordsConfig,
  IngestRecordsResult,
  KnowledgeGraphSnapshot,
  KnowledgeLayerOptions,
  KnowledgePath,
  KnowledgeScoringWeights,
  NodeMappingConfig,
  PathfindingKnowledgeAdapter,
  ReinforceKnowledgeOptions,
  ReinforceableKnowledgeAdapter,
  ReinforcementReport,
} from './knowledge-layer/index.ts';

// ---------------------------------------------------------------------------
// 4. Engine Orchestrator
// ---------------------------------------------------------------------------
export {
  DEFAULT_ORCHESTRATOR_POLICY,
  EngineOrchestrator,
  EngineRegistry,
  buildExecutionPlan,
  computeExecutionWaves,
  computeFeedbackValence,
  computeP95,
  computeReliabilityScore,
  mergeEngineResults,
  validateEngineManifest,
} from './engine-orchestrator/index.ts';

export type {
  BuildExecutionPlanOptions,
  CircuitAvailability,
  CircuitBreakerConfig,
  CustomMergeStrategy,
  EngineCircuitSnapshot,
  EngineOrchestratorOptions,
  EngineOutcomeRecord,
  EngineRegistryOptions,
  ExecutionRecordResult,
  MergeContext,
  MergeOutput,
  MergeResultsOptions,
  MergeStrategy,
  OrchestrateOptions,
  OrchestrationResult,
  RegisterEngineOptions,
} from './engine-orchestrator/index.ts';

// ---------------------------------------------------------------------------
// 5. Evaluation & Governance
// ---------------------------------------------------------------------------
export {
  AuditTrail,
  BASELINE_EVALUATOR_IDS,
  BASELINE_RULE_IDS,
  EvaluationGovernance,
  GOVERNANCE_EVENT_TOPICS,
  PermissionGate,
  PolicyEngine,
  QualityEvaluator,
  createDefaultGovernanceRules,
} from './evaluation-governance/index.ts';

export type {
  AuditQueryFilter,
  AuditTrailOptions,
  AuditedManifestAuthorizationResult,
  CalibrationObservation,
  ConditionPredicate,
  CreateAuditEntryInput,
  CustomMetricCalculator,
  EvaluationGovernanceOptions,
  FailedConditionDetail,
  GovernancePhase,
  KnowledgeInput,
  LongitudinalQualityTrend,
  ManifestAuthorizationResult,
  PermissionAction,
  PermissionCheckResult,
  PermissionEvaluationContext,
  PermissionGateOptions,
  PermissionsEvaluationResult,
  PolicyEngineOptions,
  PolicyEvaluationContext,
  PolicyEvaluationResult,
  PolicyRuleFilter,
  PostExecutionEvaluationInput,
  PostExecutionEvaluationResult,
  PreExecutionEvaluationOptions,
  PreExecutionEvaluationResult,
  QualityEvaluationInput,
  QualityEvaluatorOptions,
  RuleEvaluator,
  RuleEvaluatorResult,
} from './evaluation-governance/index.ts';

// ---------------------------------------------------------------------------
// 6. AEI Core
// ---------------------------------------------------------------------------
export {
  AEI_CORE_EVENT_TOPICS,
  AEICore,
  createAEI,
  personalizeRecommendations,
} from './aei-core/index.ts';

export type {
  AEICoreOptions,
  AEICoreResponse,
  AEIDiagnostics,
  FeedbackLoopResult,
  PersonalizationOptions,
  PersonalizationResult,
  PersonalizedRecommendationDetail,
  PersonalizerWeights,
  ProcessRequestOptions,
  RecordFeedbackOptions,
} from './aei-core/index.ts';

/**
 * Nexora AEI — Intelligence Interface Barrel Exports
 */

export {
  AEI_MESSAGE_KINDS,
  CIRCUIT_STATES,
  CONSTRAINT_OPERATORS,
  GOVERNANCE_DECISIONS,
} from './types.ts';

export type {
  AdaptationReport,
  AdaptiveRecommendation,
  AEIError,
  AEIIntent,
  AEIMessageEnvelope,
  AEIMessageKind,
  AEIRequest,
  AEIResponse,
  AuditLogEntry,
  CircuitState,
  ConstraintOperator,
  ConstraintRule,
  ConstraintSet,
  ContextDelta,
  ContextPersistenceAdapter,
  ContextQueryOptions,
  DynamicPreferenceWeights,
  EngineCapability,
  EngineExecutionContext,
  EngineManifest,
  EnginePerformanceStats,
  EngineResult,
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
  OrchestratorPolicy,
  PermissionScope,
  QualityMetrics,
  ReasoningStep,
  SkippedEnginePlanEntry,
  StudentContextSnapshot,
  TagScoreMap,
  UnitInterval,
  WeightMap,
} from './types.ts';

export {
  AEI_PROTOCOL_VERSION,
  clampUnit,
  createEnvelope,
  matchesPattern,
  negotiateCapabilities,
  normalizeWeights,
  validateEnvelope,
} from './protocol.ts';

export type {
  CapabilityMatch,
  CapabilityNegotiationOptions,
  CapabilityNegotiationResult,
  CreateEnvelopeInput,
  EnvelopeValidationResult,
  NormalizeWeightsOptions,
  RejectedEngine,
} from './protocol.ts';

export { AEIEventBus } from './event-bus.ts';

export type {
  AEIEventBusOptions,
  AEIEventHandler,
  AEIListenerErrorContext,
  AEIPublishFailure,
  AEIPublishReport,
  AEISubscription,
  AEISubscriptionOptions,
  AEISubscriptionReplayOptions,
} from './event-bus.ts';

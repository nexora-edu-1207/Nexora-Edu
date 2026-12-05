/**
 * Nexora AEI — Context Manager Barrel Exports
 */

export {
  ContextVersionConflictError,
  InMemoryContextPersistenceAdapter,
} from './in-memory-adapter.ts';

export type {
  CalibratedContextDelta,
  InMemoryContextAdapterOptions,
} from './in-memory-adapter.ts';

export {
  applyTimeDecay,
  applyTimeDecayToSnapshot,
  evaluateConstraints,
  processFeedbackEvent,
  processLearningSignal,
} from './signal-processor.ts';

export type {
  ConstraintEvaluationOptions,
  ConstraintEvaluationResult,
  ConstraintRuleResult,
  CustomConstraintPredicate,
  FeedbackProcessorOptions,
  ProcessedFeedbackResult,
  ProcessedSignalResult,
  SignalKindProfile,
  SignalProcessorOptions,
  TimeDecayOptions,
} from './signal-processor.ts';

export {
  CONTEXT_EVENT_TOPICS,
  ContextManager,
} from './context-manager.ts';

export type {
  ContextDriftReport,
  ContextManagerOptions,
  ContextSeedOptions,
  DriftDetectionOptions,
  FeedbackIngestionResult,
  GetSnapshotOptions,
  SignalIngestionResult,
} from './context-manager.ts';

/**
 * Nexora AEI — Engine Orchestrator Barrel Exports
 */

export {
  computeFeedbackValence,
  computeP95,
  EngineRegistry,
  validateEngineManifest,
} from './engine-registry.ts';
export type {
  CircuitAvailability,
  CircuitBreakerConfig,
  EngineCircuitSnapshot,
  EngineOutcomeRecord,
  EngineRegistryOptions,
  ExecutionRecordResult,
  RegisterEngineOptions,
} from './engine-registry.ts';

export {
  buildExecutionPlan,
  computeExecutionWaves,
  computeReliabilityScore,
} from './planner.ts';
export type { BuildExecutionPlanOptions } from './planner.ts';

export { mergeEngineResults } from './result-merger.ts';
export type {
  CustomMergeStrategy,
  MergeContext,
  MergeOutput,
  MergeResultsOptions,
  MergeStrategy,
} from './result-merger.ts';

export {
  DEFAULT_ORCHESTRATOR_POLICY,
  EngineOrchestrator,
} from './engine-orchestrator.ts';
export type {
  EngineOrchestratorOptions,
  OrchestrateOptions,
  OrchestrationResult,
} from './engine-orchestrator.ts';

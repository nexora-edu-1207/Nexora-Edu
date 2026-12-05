/**
 * Nexora AEI — Component 6: Evaluation & Governance Barrel Exports
 */

export { PermissionGate } from './permission-gate.ts';
export type {
  ConditionPredicate,
  FailedConditionDetail,
  ManifestAuthorizationResult,
  PermissionAction,
  PermissionCheckResult,
  PermissionEvaluationContext,
  PermissionGateOptions,
  PermissionsEvaluationResult,
} from './permission-gate.ts';

export {
  BASELINE_EVALUATOR_IDS,
  BASELINE_RULE_IDS,
  createDefaultGovernanceRules,
  PolicyEngine,
} from './policy-engine.ts';
export type {
  GovernancePhase,
  KnowledgeInput,
  PolicyEngineOptions,
  PolicyEvaluationContext,
  PolicyEvaluationResult,
  PolicyRuleFilter,
  RuleEvaluator,
  RuleEvaluatorResult,
} from './policy-engine.ts';

export { QualityEvaluator } from './quality-evaluator.ts';
export type {
  CalibrationObservation,
  CustomMetricCalculator,
  LongitudinalQualityTrend,
  QualityEvaluationInput,
  QualityEvaluatorOptions,
} from './quality-evaluator.ts';

export { AuditTrail } from './audit-trail.ts';
export type {
  AuditQueryFilter,
  AuditTrailOptions,
  CreateAuditEntryInput,
} from './audit-trail.ts';

export {
  EvaluationGovernance,
  GOVERNANCE_EVENT_TOPICS,
} from './evaluation-governance.ts';
export type {
  AuditedManifestAuthorizationResult,
  EvaluationGovernanceOptions,
  PostExecutionEvaluationInput,
  PostExecutionEvaluationResult,
  PreExecutionEvaluationOptions,
  PreExecutionEvaluationResult,
} from './evaluation-governance.ts';

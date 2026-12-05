/**
 * Nexora AEI (Adaptive Educational Intelligence) — Foundational Contracts
 *
 * Shared TypeScript contracts for all 6 AEI components:
 * 1. Context Manager
 * 2. Knowledge Layer
 * 3. Intelligence Engines
 * 4. Orchestrator
 * 5. Intelligence Interface
 * 6. Evaluation & Governance
 *
 * Designed for Node.js native TypeScript execution (type-stripping compatible):
 * - No `enum`, `namespace`, or parameter properties
 * - `const ... as const` unions for closed protocol states
 * - Open-ended tags, dynamic weight maps, and configurable rules for domain concepts
 */

// ---------------------------------------------------------------------------
// Shared Primitives & Open Ontology Types
// ---------------------------------------------------------------------------

/** Normalized scalar in [0, 1]. */
export type UnitInterval = number;

/** Open-ended map of dimension/tag keys to numeric weights. */
export type WeightMap = Record<string, number>;

/** Open-ended map of ontological tag/concept IDs to scores in [0, 1]. */
export type TagScoreMap = Record<string, UnitInterval>;

/** Extensible metadata bag without rigid schema lock-in. */
export type MetadataMap = Record<string, unknown>;

export interface AEIError {
  readonly code: string;
  readonly message: string;
  readonly source?: string;
  readonly recoverable: boolean;
  readonly details?: MetadataMap;
}

// ---------------------------------------------------------------------------
// 1. Context Manager Types
// ---------------------------------------------------------------------------

export interface DynamicPreferenceWeights {
  /** Normalized weights across open-ended preference dimensions (sum to ~1 when non-empty). */
  readonly weights: WeightMap;
  /** Optional dimension-scoped weight maps (e.g., modality, pacing, format, domain). */
  readonly dimensions?: Record<string, WeightMap>;
  /** Confidence in the current preference estimates in [0, 1]. */
  readonly confidence: UnitInterval;
  /** Epistemic uncertainty from sparse or conflicting signals in [0, 1]. */
  readonly uncertainty: UnitInterval;
  /** ISO-8601 timestamp of last recalibration. */
  readonly updatedAt: string;
}

export interface LearnerObjective {
  readonly id: string;
  readonly label: string;
  readonly priority: UnitInterval;
  readonly horizon?: string;
  readonly tags?: readonly string[];
}

export interface LearnerProfile {
  readonly learnerId: string;
  readonly displayName?: string;
  /** Open-ended ontological tags describing learner context, interests, and stage. */
  readonly tags: readonly string[];
  /** Dynamic mastery/proficiency estimates keyed by open concept or skill IDs. */
  readonly masteryScores: TagScoreMap;
  /** Dynamic interest/affinity scores keyed by open domain or topic IDs. */
  readonly interestScores: TagScoreMap;
  /** Adaptive preference weight representation. */
  readonly preferences: DynamicPreferenceWeights;
  /** Open-ended learner objectives. */
  readonly objectives: readonly LearnerObjective[];
  /** Extensible profile attributes. */
  readonly attributes: MetadataMap;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LearningSignal {
  readonly signalId: string;
  readonly learnerId: string;
  /** Open-ended signal kind (e.g., "dwell", "assessment", "skip", "goal_update"). */
  readonly kind: string;
  readonly source: string;
  readonly targetIds: readonly string[];
  /** Open-ended tag/dimension deltas or observations. */
  readonly observations: WeightMap;
  /** Signal strength in [0, 1]. */
  readonly strength: UnitInterval;
  /** Confidence in signal interpretation in [0, 1]. */
  readonly confidence: UnitInterval;
  readonly timestamp: string;
  readonly metadata?: MetadataMap;
}

export interface FeedbackEvent {
  readonly feedbackId: string;
  readonly learnerId: string;
  readonly requestId: string;
  readonly responseId?: string;
  readonly recommendationId?: string;
  readonly engineId?: string;
  /** Open-ended feedback classification (e.g., "accepted", "dismissed", "helpful", "too_hard"). */
  readonly kind: string;
  /** Numeric valence/rating used for weight adaptation (typically [-1, 1] or [0, 1]). */
  readonly score: number;
  readonly comment?: string;
  readonly dimensionDeltas?: Record<string, WeightMap>;
  readonly timestamp: string;
  readonly metadata?: MetadataMap;
}

export const CONSTRAINT_OPERATORS = {
  EQ: 'eq',
  NEQ: 'neq',
  LT: 'lt',
  LTE: 'lte',
  GT: 'gt',
  GTE: 'gte',
  IN: 'in',
  NOT_IN: 'not_in',
  CONTAINS: 'contains',
  CUSTOM: 'custom',
} as const;

export type ConstraintOperator =
  (typeof CONSTRAINT_OPERATORS)[keyof typeof CONSTRAINT_OPERATORS];

export interface ConstraintRule {
  readonly id: string;
  /** Open-ended constraint category (e.g., "time", "budget", "accessibility", "prerequisite"). */
  readonly category: string;
  readonly key: string;
  readonly operator: ConstraintOperator;
  readonly value: unknown;
  /** Hard constraints filter candidates; soft constraints penalize relevance/score. */
  readonly severity: 'hard' | 'soft';
  /** Penalty weight in [0, 1] when severity is 'soft'. */
  readonly weight?: UnitInterval;
  readonly description?: string;
}

export interface ConstraintSet {
  readonly rules: readonly ConstraintRule[];
  readonly limits?: Record<string, unknown>;
  readonly updatedAt: string;
}

export interface StudentContextSnapshot {
  readonly snapshotId: string;
  readonly learnerId: string;
  readonly version: number;
  readonly profile: LearnerProfile;
  readonly constraints: ConstraintSet;
  readonly recentSignals: readonly LearningSignal[];
  readonly recentFeedback: readonly FeedbackEvent[];
  readonly sessionState: MetadataMap;
  /** Overall context completeness/freshness confidence in [0, 1]. */
  readonly confidence: UnitInterval;
  readonly capturedAt: string;
}

export interface ContextDelta {
  readonly deltaId: string;
  readonly learnerId: string;
  readonly baseVersion?: number;
  readonly source: string;
  readonly reason: string;
  readonly masteryDeltas?: WeightMap;
  readonly interestDeltas?: WeightMap;
  readonly preferenceDeltas?: Record<string, WeightMap>;
  readonly addTags?: readonly string[];
  readonly removeTags?: readonly string[];
  readonly constraintUpdates?: readonly ConstraintRule[];
  readonly sessionPatch?: MetadataMap;
  readonly confidence: UnitInterval;
  readonly timestamp: string;
}

export interface ContextQueryOptions {
  readonly limit?: number;
  readonly since?: string;
}

export interface ContextPersistenceAdapter {
  readonly adapterId: string;
  loadSnapshot(learnerId: string): Promise<StudentContextSnapshot | null>;
  saveSnapshot(snapshot: StudentContextSnapshot): Promise<void>;
  appendSignal(signal: LearningSignal): Promise<void>;
  appendFeedback(feedback: FeedbackEvent): Promise<void>;
  applyDelta(delta: ContextDelta): Promise<StudentContextSnapshot>;
  listSignals(learnerId: string, options?: ContextQueryOptions): Promise<readonly LearningSignal[]>;
  listFeedback(learnerId: string, options?: ContextQueryOptions): Promise<readonly FeedbackEvent[]>;
}

// ---------------------------------------------------------------------------
// 2. Knowledge Layer Types
// ---------------------------------------------------------------------------

export interface KnowledgeNode {
  readonly id: string;
  /** Open ontology entity kind (e.g., "concept", "skill", "resource", "pathway", "credential"). */
  readonly kind: string;
  readonly title: string;
  readonly summary?: string;
  readonly tags: readonly string[];
  /** Weighted feature/domain affinity profile. */
  readonly weights: WeightMap;
  readonly embedding?: readonly number[];
  /** Provenance/source confidence in [0, 1]. */
  readonly confidence: UnitInterval;
  readonly sourceId: string;
  readonly attributes: MetadataMap;
  readonly updatedAt: string;
}

export interface KnowledgeEdge {
  readonly id: string;
  readonly fromId: string;
  readonly toId: string;
  /** Open relationship predicate (e.g., "prerequisite_of", "leads_to", "reinforces"). */
  readonly relation: string;
  /** Edge strength in [0, 1]. */
  readonly weight: UnitInterval;
  readonly confidence: UnitInterval;
  readonly bidirectional?: boolean;
  readonly attributes?: MetadataMap;
}

export interface KnowledgeQuery {
  readonly queryId?: string;
  readonly text?: string;
  readonly kinds?: readonly string[];
  readonly requiredTags?: readonly string[];
  readonly preferredTags?: readonly string[];
  readonly targetWeights?: WeightMap;
  readonly embedding?: readonly number[];
  readonly seedNodeIds?: readonly string[];
  readonly maxHops?: number;
  readonly relations?: readonly string[];
  readonly minConfidence?: UnitInterval;
  readonly constraints?: ConstraintSet;
  readonly limit?: number;
}

export interface KnowledgeMatch {
  readonly node: KnowledgeNode;
  readonly score: UnitInterval;
  readonly confidence: UnitInterval;
  readonly scoreBreakdown: WeightMap;
  readonly matchedTags: readonly string[];
  readonly path?: readonly KnowledgeEdge[];
  readonly rationale?: string;
}

export interface KnowledgeGraphStats {
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly nodesByKind: Record<string, number>;
  readonly edgesByRelation: Record<string, number>;
  readonly sourceCount: number;
  readonly averageConfidence: UnitInterval;
  readonly lastIndexedAt: string;
}

export interface KnowledgeNeighborOptions {
  readonly relations?: readonly string[];
  readonly direction?: 'out' | 'in' | 'both';
  readonly limit?: number;
}

export interface KnowledgeNeighbor {
  readonly node: KnowledgeNode;
  readonly edge: KnowledgeEdge;
}

export interface KnowledgeSourceAdapter {
  readonly sourceId: string;
  readonly name: string;
  readonly priority: number;
  query(query: KnowledgeQuery): Promise<readonly KnowledgeMatch[]>;
  getNode(nodeId: string): Promise<KnowledgeNode | null>;
  getNeighbors(nodeId: string, options?: KnowledgeNeighborOptions): Promise<readonly KnowledgeNeighbor[]>;
  upsertNodes?(nodes: readonly KnowledgeNode[]): Promise<void>;
  upsertEdges?(edges: readonly KnowledgeEdge[]): Promise<void>;
  getStats(): Promise<KnowledgeGraphStats>;
}

// ---------------------------------------------------------------------------
// 3. Intelligence Interface & Engine Types
// ---------------------------------------------------------------------------

export interface EngineCapability {
  /** Unique capability identifier (e.g., "pathway.discovery", "skill.gap_diagnosis"). */
  readonly id: string;
  /** Open-ended capability domain. */
  readonly domain: string;
  readonly description: string;
  /** Supported intent action patterns (supports exact, prefix wildcard "foo.*", or "*"). */
  readonly supportedIntents: readonly string[];
  readonly requiredContextKeys?: readonly string[];
  /** Baseline priority weight in [0, 1]. */
  readonly basePriority: UnitInterval;
  readonly tags?: readonly string[];
}

export interface EngineManifest {
  readonly engineId: string;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly capabilities: readonly EngineCapability[];
  readonly requiredPermissions: readonly PermissionScope[];
  readonly defaultTimeoutMs: number;
  readonly maxConcurrency?: number;
  readonly tags?: readonly string[];
  readonly metadata?: MetadataMap;
}

export interface EnginePerformanceStats {
  readonly engineId: string;
  readonly totalExecutions: number;
  readonly successCount: number;
  readonly failureCount: number;
  readonly timeoutCount: number;
  readonly averageLatencyMs: number;
  readonly p95LatencyMs: number;
  readonly averageQualityScore: UnitInterval;
  readonly averageConfidence: UnitInterval;
  readonly lastExecutedAt?: string;
}

export interface AEIIntent {
  /** Open-ended primary action identifier (e.g., "recommend.pathways", "assess.readiness"). */
  readonly action: string;
  /** Open-ended domain tags relevant to this intent. */
  readonly domains: readonly string[];
  readonly goal?: string;
  /** Weighted multi-facet intent distribution. */
  readonly facetWeights?: WeightMap;
  readonly urgency?: UnitInterval;
}

export interface AEIRequest {
  readonly requestId: string;
  readonly correlationId: string;
  readonly learnerId: string;
  readonly intent: AEIIntent;
  readonly payload: MetadataMap;
  readonly constraints?: ConstraintSet;
  readonly preferredCapabilities?: readonly string[];
  readonly maxRecommendations?: number;
  readonly timeoutMs?: number;
  readonly traceEnabled?: boolean;
  readonly timestamp: string;
  readonly metadata?: MetadataMap;
}

export interface ReasoningStep {
  readonly stepId: string;
  readonly engineId: string;
  readonly order: number;
  readonly operation: string;
  readonly summary: string;
  readonly inputsUsed: readonly string[];
  readonly evidenceIds?: readonly string[];
  readonly weightContributions?: WeightMap;
  readonly confidence: UnitInterval;
  readonly durationMs?: number;
}

export interface AdaptiveRecommendation {
  readonly recommendationId: string;
  readonly engineId: string;
  /** Open-ended recommendation category. */
  readonly kind: string;
  readonly title: string;
  readonly description: string;
  /** Relevance/utility score in [0, 1]. */
  readonly score: UnitInterval;
  readonly confidence: UnitInterval;
  readonly uncertainty: UnitInterval;
  readonly tags: readonly string[];
  readonly preferenceAlignment: WeightMap;
  readonly knowledgeNodeIds?: readonly string[];
  readonly actionItems?: readonly string[];
  readonly rationale: string;
  readonly metadata?: MetadataMap;
}

export interface AdaptationReport {
  readonly learnerId: string;
  readonly snapshotVersionBefore: number;
  readonly snapshotVersionAfter: number;
  readonly appliedDeltas: readonly ContextDelta[];
  readonly weightShifts: Record<string, WeightMap>;
  readonly uncertaintyDelta: number;
  readonly notes: readonly string[];
}

export interface EngineExecutionContext {
  readonly request: AEIRequest;
  readonly snapshot: StudentContextSnapshot;
  readonly knowledge: KnowledgeSourceAdapter;
  readonly permissions: readonly PermissionScope[];
  readonly emitEvent?: <TPayload>(topic: string, payload: TPayload, metadata?: MetadataMap) => Promise<void>;
  readonly signal?: AbortSignal;
  readonly budgetRemainingMs?: number;
}

export interface EngineResult {
  readonly engineId: string;
  readonly status: 'ok' | 'partial' | 'skipped' | 'error';
  readonly recommendations: readonly AdaptiveRecommendation[];
  readonly reasoningSteps: readonly ReasoningStep[];
  readonly proposedDeltas?: readonly ContextDelta[];
  readonly confidence: UnitInterval;
  readonly uncertainty: UnitInterval;
  readonly durationMs: number;
  readonly warnings?: readonly string[];
  readonly error?: AEIError;
  readonly metadata?: MetadataMap;
}

export interface IntelligenceEngine {
  readonly manifest: EngineManifest;
  /**
   * Dynamically scores engine relevance for the request & learner snapshot in [0, 1].
   */
  assessRelevance(request: AEIRequest, context: StudentContextSnapshot): Promise<UnitInterval> | UnitInterval;
  /**
   * Executes adaptive reasoning using the injected execution context.
   */
  execute(context: EngineExecutionContext): Promise<EngineResult>;
  /**
   * Optional feedback hook for continuous engine self-calibration.
   */
  onFeedback?(feedback: FeedbackEvent, snapshot: StudentContextSnapshot): Promise<void> | void;
}

export interface AEIResponse {
  readonly responseId: string;
  readonly requestId: string;
  readonly correlationId: string;
  readonly learnerId: string;
  readonly status: 'ok' | 'partial' | 'blocked' | 'error';
  readonly recommendations: readonly AdaptiveRecommendation[];
  readonly reasoningTrace: readonly ReasoningStep[];
  readonly adaptation?: AdaptationReport;
  readonly governanceVerdict?: GovernanceVerdict;
  readonly executionTrace?: readonly ExecutionTraceEntry[];
  readonly confidence: UnitInterval;
  readonly uncertainty: UnitInterval;
  readonly durationMs: number;
  readonly errors?: readonly AEIError[];
  readonly timestamp: string;
  readonly metadata?: MetadataMap;
}

export const AEI_MESSAGE_KINDS = {
  REQUEST: 'request',
  RESPONSE: 'response',
  EVENT: 'event',
  ERROR: 'error',
  HEARTBEAT: 'heartbeat',
} as const;

export type AEIMessageKind = (typeof AEI_MESSAGE_KINDS)[keyof typeof AEI_MESSAGE_KINDS];

export interface AEIMessageEnvelope<TPayload = unknown> {
  readonly envelopeId: string;
  readonly protocolVersion: string;
  readonly kind: AEIMessageKind;
  readonly topic: string;
  readonly source: string;
  readonly target?: string;
  readonly correlationId: string;
  readonly causationId?: string;
  readonly timestamp: string;
  readonly ttlMs?: number;
  readonly payload: TPayload;
  readonly metadata?: MetadataMap;
}

// ---------------------------------------------------------------------------
// 4. Orchestrator Types
// ---------------------------------------------------------------------------

export const CIRCUIT_STATES = {
  CLOSED: 'closed',
  OPEN: 'open',
  HALF_OPEN: 'half_open',
} as const;

export type CircuitState = (typeof CIRCUIT_STATES)[keyof typeof CIRCUIT_STATES];

export interface OrchestratorPolicy {
  readonly policyId: string;
  readonly maxConcurrentEngines: number;
  readonly maxEnginesPerRequest: number;
  readonly minRelevanceThreshold: UnitInterval;
  readonly defaultTimeoutMs: number;
  readonly totalRequestBudgetMs: number;
  readonly failureThresholdToOpenCircuit: number;
  readonly circuitResetTimeoutMs: number;
  readonly mergeStrategy: 'weighted_score' | 'confidence_weighted' | 'consensus' | 'custom';
  readonly allowPartialResults: boolean;
  readonly requireGovernanceCheck: boolean;
  readonly weights?: WeightMap;
}

export interface ExecutionPlanStep {
  readonly engineId: string;
  readonly relevanceScore: UnitInterval;
  readonly priority: number;
  readonly timeoutMs: number;
  readonly dependsOn?: readonly string[];
  readonly rationale: string;
}

export interface SkippedEnginePlanEntry {
  readonly engineId: string;
  readonly relevanceScore: UnitInterval;
  readonly reason: string;
}

export interface ExecutionPlan {
  readonly planId: string;
  readonly requestId: string;
  readonly policyId: string;
  readonly selectedEngines: readonly ExecutionPlanStep[];
  readonly skippedEngines: readonly SkippedEnginePlanEntry[];
  readonly parallelizable: boolean;
  readonly createdAt: string;
}

export interface ExecutionTraceEntry {
  readonly engineId: string;
  readonly phase: 'relevance' | 'governance_pre' | 'execute' | 'governance_post' | 'merge';
  readonly status: 'ok' | 'partial' | 'skipped' | 'timeout' | 'circuit_open' | 'blocked' | 'error';
  readonly circuitState: CircuitState;
  readonly relevanceScore?: UnitInterval;
  readonly startedAt: string;
  readonly durationMs: number;
  readonly recommendationCount: number;
  readonly message?: string;
}

// ---------------------------------------------------------------------------
// 5. Evaluation & Governance Types
// ---------------------------------------------------------------------------

export interface PermissionScope {
  readonly scope: string;
  readonly resource?: string;
  readonly actions: readonly ('read' | 'write' | 'execute' | 'emit' | 'admin')[];
  readonly conditions?: MetadataMap;
}

export interface GovernanceRule {
  readonly ruleId: string;
  readonly name: string;
  /** Open-ended governance category (e.g., "safety", "privacy", "fairness", "calibration"). */
  readonly category: string;
  readonly description: string;
  readonly severity: 'info' | 'warning' | 'blocking';
  readonly enabled: boolean;
  /** Configurable rule thresholds and parameters. */
  readonly parameters: MetadataMap;
  readonly appliesToIntents?: readonly string[];
  readonly appliesToEngines?: readonly string[];
}

export interface GovernanceFinding {
  readonly findingId: string;
  readonly ruleId: string;
  readonly severity: 'info' | 'warning' | 'blocking';
  readonly targetId?: string;
  readonly message: string;
  readonly remediation?: string;
  readonly evidence?: MetadataMap;
}

export const GOVERNANCE_DECISIONS = {
  ALLOW: 'allow',
  WARN: 'warn',
  MODIFY: 'modify',
  DENY: 'deny',
} as const;

export type GovernanceDecision =
  (typeof GOVERNANCE_DECISIONS)[keyof typeof GOVERNANCE_DECISIONS];

export interface GovernanceVerdict {
  readonly verdictId: string;
  readonly decision: GovernanceDecision;
  readonly passed: boolean;
  readonly findings: readonly GovernanceFinding[];
  readonly evaluatedRuleIds: readonly string[];
  readonly complianceScore: UnitInterval;
  readonly evaluatedAt: string;
}

export interface AuditLogEntry {
  readonly auditId: string;
  readonly timestamp: string;
  readonly actorId: string;
  readonly actorKind: 'learner' | 'engine' | 'orchestrator' | 'governance' | 'system';
  readonly action: string;
  readonly resource: string;
  readonly correlationId: string;
  readonly outcome: 'success' | 'denied' | 'error';
  readonly permissionsChecked?: readonly PermissionScope[];
  readonly verdictId?: string;
  readonly details?: MetadataMap;
}

export interface QualityMetrics {
  readonly requestId: string;
  readonly learnerId: string;
  readonly relevanceScore: UnitInterval;
  readonly diversityScore: UnitInterval;
  readonly calibrationScore: UnitInterval;
  readonly explainabilityScore: UnitInterval;
  readonly adaptationGain: number;
  readonly latencyMs: number;
  readonly acceptanceRate?: UnitInterval;
  readonly customMetrics?: WeightMap;
  readonly computedAt: string;
}

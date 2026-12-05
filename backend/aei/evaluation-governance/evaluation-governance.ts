/**
 * Nexora AEI — Unified Evaluation & Governance Coordinator
 *
 * Ties together PermissionGate, PolicyEngine, QualityEvaluator, and AuditTrail
 * with optional AEIEventBus lifecycle notifications (`governance.verdict`,
 * `governance.blocked`, `governance.audit`).
 */

import { AEI_MESSAGE_KINDS } from '../intelligence-interface/index.ts';
import type {
  AdaptationReport,
  AdaptiveRecommendation,
  AEIEventBus,
  AEIRequest,
  AuditLogEntry,
  EngineManifest,
  FeedbackEvent,
  GovernanceVerdict,
  PermissionScope,
  QualityMetrics,
  ReasoningStep,
  StudentContextSnapshot,
  UnitInterval,
} from '../intelligence-interface/index.ts';
import { AuditTrail } from './audit-trail.ts';
import type { AuditQueryFilter, AuditTrailOptions } from './audit-trail.ts';
import { PermissionGate } from './permission-gate.ts';
import type {
  ManifestAuthorizationResult,
  PermissionEvaluationContext,
  PermissionGateOptions,
} from './permission-gate.ts';
import { PolicyEngine } from './policy-engine.ts';
import type {
  KnowledgeInput,
  PolicyEvaluationResult,
  PolicyEngineOptions,
} from './policy-engine.ts';
import { QualityEvaluator } from './quality-evaluator.ts';
import type {
  CalibrationObservation,
  QualityEvaluatorOptions,
} from './quality-evaluator.ts';

export const GOVERNANCE_EVENT_TOPICS = {
  VERDICT: 'governance.verdict',
  BLOCKED: 'governance.blocked',
  AUDIT: 'governance.audit',
} as const;

export interface EvaluationGovernanceOptions {
  readonly permissionGate?: PermissionGate;
  readonly policyEngine?: PolicyEngine;
  readonly qualityEvaluator?: QualityEvaluator;
  readonly auditTrail?: AuditTrail;
  readonly permissionGateOptions?: PermissionGateOptions;
  readonly policyEngineOptions?: PolicyEngineOptions;
  readonly qualityEvaluatorOptions?: QualityEvaluatorOptions;
  readonly auditTrailOptions?: AuditTrailOptions;
  readonly eventBus?: AEIEventBus;
  readonly sourceId?: string;
}

export interface PreExecutionEvaluationOptions {
  readonly requiredPermissions?: readonly PermissionScope[];
  readonly permissionContext?: PermissionEvaluationContext;
  readonly actorId?: string;
  readonly actorKind?: AuditLogEntry['actorKind'];
}

export interface PreExecutionEvaluationResult extends PolicyEvaluationResult {
  readonly auditEntry: AuditLogEntry;
}

export interface PostExecutionEvaluationInput {
  readonly request: AEIRequest;
  readonly snapshot: StudentContextSnapshot;
  readonly recommendations: readonly AdaptiveRecommendation[];
  readonly trace: readonly ReasoningStep[];
  readonly knowledge?: KnowledgeInput;
  readonly latencyMs?: number;
  readonly adaptation?: AdaptationReport;
  readonly previousSnapshot?: StudentContextSnapshot;
  readonly engineIds?: readonly string[];
  readonly feedbackHistory?: readonly FeedbackEvent[];
  readonly evaluateQuality?: boolean;
  readonly actorId?: string;
  readonly actorKind?: AuditLogEntry['actorKind'];
}

export interface PostExecutionEvaluationResult extends PolicyEvaluationResult {
  readonly qualityMetrics?: QualityMetrics;
  readonly auditEntry: AuditLogEntry;
}

export interface AuditedManifestAuthorizationResult extends ManifestAuthorizationResult {
  readonly auditEntry: AuditLogEntry;
}

export class EvaluationGovernance {
  readonly permissionGate: PermissionGate;
  readonly policyEngine: PolicyEngine;
  readonly qualityEvaluator: QualityEvaluator;
  readonly auditTrail: AuditTrail;
  private readonly eventBus?: AEIEventBus;
  private readonly sourceId: string;

  constructor(options: EvaluationGovernanceOptions = {}) {
    this.permissionGate =
      options.permissionGate ?? new PermissionGate(options.permissionGateOptions);
    this.policyEngine =
      options.policyEngine ?? new PolicyEngine(options.policyEngineOptions);
    this.qualityEvaluator =
      options.qualityEvaluator ?? new QualityEvaluator(options.qualityEvaluatorOptions);
    this.auditTrail = options.auditTrail ?? new AuditTrail(options.auditTrailOptions);
    this.eventBus = options.eventBus;
    this.sourceId = options.sourceId ?? 'evaluation-governance';
  }

  /**
   * Authorizes a single EngineManifest's requiredPermissions, records an immutable
   * AuditLogEntry, and emits governance events when an AEIEventBus is configured.
   */
  async authorizeEngine(
    manifest: EngineManifest,
    grantedPermissions: readonly PermissionScope[],
    context: PermissionEvaluationContext = {}
  ): Promise<AuditedManifestAuthorizationResult> {
    const authResult = this.permissionGate.authorizeManifest(
      manifest,
      grantedPermissions,
      context
    );

    const correlationId =
      context.request?.correlationId ?? `engine:${manifest.engineId}`;
    const auditEntry = this.auditTrail.record({
      actorId: context.actorId ?? manifest.engineId,
      actorKind: 'engine',
      action: 'engine.authorize',
      resource: manifest.engineId,
      correlationId,
      outcome: authResult.authorized ? 'success' : 'denied',
      permissionsChecked: manifest.requiredPermissions,
      details: {
        authorized: authResult.authorized,
        summary: authResult.evaluation.summary,
        missingPermissionCount: authResult.evaluation.missingPermissions.length,
        failedConditionCount: authResult.evaluation.failedConditions.length,
      },
    });

    await this.emitAuditEvent(auditEntry);
    if (!authResult.authorized) {
      await this.emitBlockedEvent({
        phase: 'permission',
        correlationId,
        targetId: manifest.engineId,
        reason: authResult.evaluation.summary,
        missingPermissions: authResult.evaluation.missingPermissions,
        failedConditions: authResult.evaluation.failedConditions,
      });
    }

    return {
      ...authResult,
      auditEntry,
    };
  }

  /**
   * Filters a list of EngineManifests, recording authorization audit records for each.
   */
  async filterAuthorizedEngines(
    manifests: readonly EngineManifest[],
    grantedPermissions: readonly PermissionScope[],
    context: PermissionEvaluationContext = {}
  ): Promise<{
    readonly authorized: readonly EngineManifest[];
    readonly denied: readonly AuditedManifestAuthorizationResult[];
  }> {
    const authorized: EngineManifest[] = [];
    const denied: AuditedManifestAuthorizationResult[] = [];

    for (const manifest of manifests) {
      const result = await this.authorizeEngine(manifest, grantedPermissions, context);
      if (result.authorized) {
        authorized.push(manifest);
      } else {
        denied.push(result);
      }
    }

    return { authorized, denied };
  }

  /**
   * Runs pre-execution permission checks (if `requiredPermissions` are specified)
   * and declarative policy rules, logs an immutable audit entry, and emits events.
   */
  async evaluatePreExecution(
    request: AEIRequest,
    snapshot: StudentContextSnapshot,
    permissions: readonly PermissionScope[],
    options: PreExecutionEvaluationOptions = {}
  ): Promise<PreExecutionEvaluationResult> {
    if (options.requiredPermissions && options.requiredPermissions.length > 0) {
      const permResult = this.permissionGate.evaluatePermissions(
        options.requiredPermissions,
        permissions,
        {
          request,
          snapshot,
          ...options.permissionContext,
        }
      );

      if (!permResult.authorized) {
        const verdict: GovernanceVerdict = {
          verdictId: `perm-${request.requestId}`,
          decision: 'deny',
          passed: false,
          findings: [
            {
              findingId: `perm-finding-${request.requestId}`,
              ruleId: 'permission-gate',
              severity: 'blocking',
              targetId: request.requestId,
              message: permResult.summary,
              remediation: 'Grant the missing scopes or satisfy required conditions.',
              evidence: {
                missingPermissions: permResult.missingPermissions,
                failedConditions: permResult.failedConditions,
              },
            },
          ],
          evaluatedRuleIds: ['permission-gate'],
          complianceScore: 0,
          evaluatedAt: new Date().toISOString(),
        };

        const auditEntry = this.auditTrail.record({
          actorId: options.actorId ?? request.learnerId,
          actorKind: options.actorKind ?? 'learner',
          action: 'governance.pre_execution',
          resource: request.intent.action,
          correlationId: request.correlationId,
          outcome: 'denied',
          permissionsChecked: options.requiredPermissions,
          verdictId: verdict.verdictId,
          details: {
            decision: verdict.decision,
            reason: permResult.summary,
          },
        });

        await this.emitVerdictEvent('pre', request, verdict, false);
        await this.emitBlockedEvent({
          phase: 'pre',
          correlationId: request.correlationId,
          requestId: request.requestId,
          verdict,
        });
        await this.emitAuditEvent(auditEntry);

        return {
          verdict,
          recommendations: [],
          trace: [],
          modified: false,
          auditEntry,
        };
      }
    }

    const policyResult = await this.policyEngine.evaluatePreExecution(
      request,
      snapshot,
      permissions
    );

    const auditEntry = this.auditTrail.record({
      actorId: options.actorId ?? request.learnerId,
      actorKind: options.actorKind ?? 'orchestrator',
      action: 'governance.pre_execution',
      resource: request.intent.action,
      correlationId: request.correlationId,
      outcome: policyResult.verdict.passed ? 'success' : 'denied',
      permissionsChecked: permissions,
      verdictId: policyResult.verdict.verdictId,
      details: {
        decision: policyResult.verdict.decision,
        complianceScore: policyResult.verdict.complianceScore,
        findingCount: policyResult.verdict.findings.length,
        evaluatedRuleIds: policyResult.verdict.evaluatedRuleIds,
      },
    });

    await this.emitVerdictEvent('pre', request, policyResult.verdict, policyResult.modified);
    if (!policyResult.verdict.passed) {
      await this.emitBlockedEvent({
        phase: 'pre',
        correlationId: request.correlationId,
        requestId: request.requestId,
        verdict: policyResult.verdict,
      });
    }
    await this.emitAuditEvent(auditEntry);

    return {
      ...policyResult,
      auditEntry,
    };
  }

  /**
   * Runs post-execution governance rules, computes QualityMetrics, records an
   * immutable audit entry, and emits governance lifecycle events.
   */
  async evaluatePostExecution(
    input: PostExecutionEvaluationInput
  ): Promise<PostExecutionEvaluationResult> {
    const policyResult = await this.policyEngine.evaluatePostExecution(
      input.request,
      input.snapshot,
      input.recommendations,
      input.trace,
      input.knowledge
    );

    const evaluateQuality = input.evaluateQuality ?? true;
    const qualityMetrics = evaluateQuality
      ? this.qualityEvaluator.evaluate({
          request: input.request,
          snapshot: input.snapshot,
          recommendations: policyResult.recommendations,
          reasoningTrace: policyResult.trace,
          latencyMs: input.latencyMs ?? 0,
          adaptation: input.adaptation,
          previousSnapshot: input.previousSnapshot,
          engineIds: input.engineIds,
          feedbackHistory: input.feedbackHistory,
        })
      : undefined;

    const auditEntry = this.auditTrail.record({
      actorId: input.actorId ?? 'governance',
      actorKind: input.actorKind ?? 'governance',
      action: 'governance.post_execution',
      resource: input.request.intent.action,
      correlationId: input.request.correlationId,
      outcome: policyResult.verdict.passed ? 'success' : 'denied',
      verdictId: policyResult.verdict.verdictId,
      details: {
        decision: policyResult.verdict.decision,
        complianceScore: policyResult.verdict.complianceScore,
        modified: policyResult.modified,
        findingCount: policyResult.verdict.findings.length,
        recommendationCount: policyResult.recommendations.length,
        ...(qualityMetrics ? { qualityMetrics } : {}),
      },
    });

    await this.emitVerdictEvent('post', input.request, policyResult.verdict, policyResult.modified);
    if (!policyResult.verdict.passed) {
      await this.emitBlockedEvent({
        phase: 'post',
        correlationId: input.request.correlationId,
        requestId: input.request.requestId,
        verdict: policyResult.verdict,
      });
    }
    await this.emitAuditEvent(auditEntry);

    return {
      ...policyResult,
      ...(qualityMetrics !== undefined ? { qualityMetrics } : {}),
      auditEntry,
    };
  }

  /**
   * Records a learner FeedbackEvent into QualityEvaluator and logs an audit entry.
   */
  async recordFeedback(
    feedback: FeedbackEvent,
    predictedConfidence?: UnitInterval,
    correlationId?: string
  ): Promise<{
    readonly observation: CalibrationObservation;
    readonly auditEntry: AuditLogEntry;
  }> {
    const observation = this.qualityEvaluator.recordFeedback(
      feedback,
      predictedConfidence
    );
    const auditEntry = this.auditTrail.record({
      actorId: feedback.learnerId,
      actorKind: 'learner',
      action: 'feedback.record',
      resource: feedback.recommendationId ?? feedback.engineId ?? feedback.requestId,
      correlationId: correlationId ?? feedback.requestId,
      outcome: 'success',
      details: {
        feedbackId: feedback.feedbackId,
        kind: feedback.kind,
        score: feedback.score,
        accepted: observation.accepted,
        ...(observation.calibrationError !== undefined
          ? { calibrationError: observation.calibrationError }
          : {}),
      },
    });
    await this.emitAuditEvent(auditEntry);
    return { observation, auditEntry };
  }

  queryAuditTrail(filter?: AuditQueryFilter): readonly AuditLogEntry[] {
    return this.auditTrail.query(filter);
  }

  private async emitVerdictEvent(
    phase: 'pre' | 'post',
    request: AEIRequest,
    verdict: GovernanceVerdict,
    modified: boolean
  ): Promise<void> {
    if (!this.eventBus) {
      return;
    }
    await this.eventBus.emit(
      GOVERNANCE_EVENT_TOPICS.VERDICT,
      this.sourceId,
      {
        phase,
        requestId: request.requestId,
        learnerId: request.learnerId,
        verdict,
        modified,
      },
      {
        kind: AEI_MESSAGE_KINDS.EVENT,
        correlationId: request.correlationId,
      }
    );
  }

  private async emitBlockedEvent(payload: {
    readonly phase: 'permission' | 'pre' | 'post';
    readonly correlationId: string;
    readonly requestId?: string;
    readonly targetId?: string;
    readonly reason?: string;
    readonly verdict?: GovernanceVerdict;
    readonly missingPermissions?: readonly PermissionScope[];
    readonly failedConditions?: readonly unknown[];
  }): Promise<void> {
    if (!this.eventBus) {
      return;
    }
    await this.eventBus.emit(
      GOVERNANCE_EVENT_TOPICS.BLOCKED,
      this.sourceId,
      payload,
      {
        kind: AEI_MESSAGE_KINDS.EVENT,
        correlationId: payload.correlationId,
      }
    );
  }

  private async emitAuditEvent(entry: AuditLogEntry): Promise<void> {
    if (!this.eventBus) {
      return;
    }
    await this.eventBus.emit(
      GOVERNANCE_EVENT_TOPICS.AUDIT,
      this.sourceId,
      entry,
      {
        kind: AEI_MESSAGE_KINDS.EVENT,
        correlationId: entry.correlationId,
      }
    );
  }
}

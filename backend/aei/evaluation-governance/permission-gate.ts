/**
 * Nexora AEI — Permission Gate
 *
 * Evaluates PermissionScopes with wildcard/hierarchical scope matching,
 * action verification (`read | write | execute | emit | admin`), pluggable
 * dynamic condition predicates (e.g. learner consent, age/guardian checks),
 * and pre-execution authorization of EngineManifest.requiredPermissions.
 */

import type {
  AEIRequest,
  EngineManifest,
  MetadataMap,
  PermissionScope,
  StudentContextSnapshot,
} from '../intelligence-interface/index.ts';
import {
  isPlainObject,
  matchesHierarchicalPattern,
  readMetadataValue,
} from './shared.ts';

export type PermissionAction = PermissionScope['actions'][number];

export interface PermissionEvaluationContext {
  readonly request?: AEIRequest;
  readonly snapshot?: StudentContextSnapshot;
  readonly attributes?: MetadataMap;
  readonly actorId?: string;
}

export type ConditionPredicate = (
  conditionValue: unknown,
  scope: PermissionScope,
  context: PermissionEvaluationContext
) => boolean;

export interface FailedConditionDetail {
  readonly scope: string;
  readonly conditionKey: string;
  readonly expectedValue: unknown;
  readonly source: 'required' | 'granted';
  readonly reason: string;
}

export interface PermissionCheckResult {
  readonly required: PermissionScope;
  readonly allowed: boolean;
  readonly matchedGrant?: PermissionScope;
  readonly failedConditions: readonly FailedConditionDetail[];
  readonly reason: string;
}

export interface PermissionsEvaluationResult {
  readonly authorized: boolean;
  readonly results: readonly PermissionCheckResult[];
  readonly missingPermissions: readonly PermissionScope[];
  readonly failedConditions: readonly FailedConditionDetail[];
  readonly grantedEffectiveScopes: readonly PermissionScope[];
  readonly summary: string;
}

export interface ManifestAuthorizationResult {
  readonly engineId: string;
  readonly authorized: boolean;
  readonly evaluation: PermissionsEvaluationResult;
}

export interface PermissionGateOptions {
  /** Whether to install default declarative condition predicates (default: true). */
  readonly includeDefaultPredicates?: boolean;
  /** Default adult age threshold used when checking guardian/age rules (default: 18). */
  readonly adultAgeThreshold?: number;
}

function getContextAttribute(context: PermissionEvaluationContext, key: string): unknown {
  const fromAttributes = readMetadataValue(context.attributes, key);
  if (fromAttributes !== undefined) {
    return fromAttributes;
  }
  const fromProfile = readMetadataValue(context.snapshot?.profile.attributes, key);
  if (fromProfile !== undefined) {
    return fromProfile;
  }
  const fromSession = readMetadataValue(context.snapshot?.sessionState, key);
  if (fromSession !== undefined) {
    return fromSession;
  }
  return readMetadataValue(context.request?.metadata, key);
}

function resolveConsentFlag(
  consentKey: string,
  context: PermissionEvaluationContext
): boolean {
  const direct = getContextAttribute(context, consentKey);
  if (typeof direct === 'boolean') {
    return direct;
  }
  const consentsMap = getContextAttribute(context, 'consents');
  if (isPlainObject(consentsMap) && typeof consentsMap[consentKey] === 'boolean') {
    return consentsMap[consentKey] as boolean;
  }
  const consentFlags = getContextAttribute(context, 'consentFlags');
  if (isPlainObject(consentFlags) && typeof consentFlags[consentKey] === 'boolean') {
    return consentFlags[consentKey] as boolean;
  }
  return false;
}

function createDefaultConditionPredicates(
  adultAgeThreshold: number
): Map<string, ConditionPredicate> {
  const predicates = new Map<string, ConditionPredicate>();

  predicates.set('requireConsent', (expected, _scope, context) => {
    if (expected === false) {
      return true;
    }
    if (typeof expected === 'string' && expected.trim().length > 0) {
      return resolveConsentFlag(expected.trim(), context);
    }
    const generalConsent =
      getContextAttribute(context, 'consentGranted') ??
      getContextAttribute(context, 'consent');
    return generalConsent === true;
  });

  predicates.set('consentKeys', (expected, _scope, context) => {
    if (!Array.isArray(expected)) {
      return true;
    }
    return expected.every(
      (key) => typeof key === 'string' && resolveConsentFlag(key, context)
    );
  });

  predicates.set('minAge', (expected, _scope, context) => {
    if (typeof expected !== 'number' || !Number.isFinite(expected)) {
      return true;
    }
    const age = getContextAttribute(context, 'age');
    if (typeof age !== 'number' || !Number.isFinite(age)) {
      return false;
    }
    if (age >= expected) {
      return true;
    }
    // Allow guardian override only if explicitly flagged on the scope conditions or context
    return false;
  });

  predicates.set('maxAge', (expected, _scope, context) => {
    if (typeof expected !== 'number' || !Number.isFinite(expected)) {
      return true;
    }
    const age = getContextAttribute(context, 'age');
    return typeof age === 'number' && Number.isFinite(age) && age <= expected;
  });

  predicates.set('requireGuardianApproval', (expected, _scope, context) => {
    if (expected !== true) {
      return true;
    }
    const age = getContextAttribute(context, 'age');
    if (typeof age === 'number' && Number.isFinite(age) && age >= adultAgeThreshold) {
      return true;
    }
    return (
      getContextAttribute(context, 'guardianApproved') === true ||
      getContextAttribute(context, 'guardianConsent') === true
    );
  });

  predicates.set('minAgeOrGuardian', (expected, _scope, context) => {
    if (typeof expected !== 'number' || !Number.isFinite(expected)) {
      return true;
    }
    const age = getContextAttribute(context, 'age');
    if (typeof age === 'number' && Number.isFinite(age) && age >= expected) {
      return true;
    }
    return (
      getContextAttribute(context, 'guardianApproved') === true ||
      getContextAttribute(context, 'guardianConsent') === true
    );
  });

  predicates.set('allowedRoles', (expected, _scope, context) => {
    if (!Array.isArray(expected)) {
      return true;
    }
    const role = getContextAttribute(context, 'role');
    return typeof role === 'string' && expected.includes(role);
  });

  predicates.set('allowedEnvironments', (expected, _scope, context) => {
    if (!Array.isArray(expected)) {
      return true;
    }
    const env = getContextAttribute(context, 'environment');
    return typeof env === 'string' && expected.includes(env);
  });

  predicates.set('learnerId', (expected, _scope, context) => {
    if (typeof expected !== 'string') {
      return true;
    }
    const actual = context.snapshot?.learnerId ?? context.request?.learnerId;
    return actual === expected;
  });

  return predicates;
}

export class PermissionGate {
  private readonly conditionPredicates: Map<string, ConditionPredicate>;

  constructor(options: PermissionGateOptions = {}) {
    const includeDefaults = options.includeDefaultPredicates ?? true;
    const adultThreshold = options.adultAgeThreshold ?? 18;
    this.conditionPredicates = includeDefaults
      ? createDefaultConditionPredicates(adultThreshold)
      : new Map();
  }

  /**
   * Registers or replaces a dynamic condition predicate evaluated when a
   * PermissionScope includes `conditions[conditionKey]`.
   */
  registerConditionPredicate(conditionKey: string, predicate: ConditionPredicate): void {
    const key = conditionKey.trim();
    if (key.length === 0) {
      throw new TypeError('Condition predicate key must be a non-empty string.');
    }
    if (typeof predicate !== 'function') {
      throw new TypeError('Condition predicate must be a function.');
    }
    this.conditionPredicates.set(key, predicate);
  }

  unregisterConditionPredicate(conditionKey: string): boolean {
    return this.conditionPredicates.delete(conditionKey.trim());
  }

  listConditionPredicateKeys(): readonly string[] {
    return Array.from(this.conditionPredicates.keys());
  }

  /**
   * Checks whether a granted scope structurally covers a required scope and actions.
   */
  scopeMatches(required: PermissionScope, granted: PermissionScope): boolean {
    const scopeMatched =
      granted.scope === '*' || matchesHierarchicalPattern(granted.scope, required.scope);
    if (!scopeMatched) {
      return false;
    }

    if (required.resource !== undefined) {
      if (
        granted.resource !== undefined &&
        granted.resource !== '*' &&
        !matchesHierarchicalPattern(granted.resource, required.resource)
      ) {
        return false;
      }
    }

    if (granted.actions.includes('admin')) {
      return true;
    }
    return required.actions.every((action) => granted.actions.includes(action));
  }

  /**
   * Evaluates all conditions attached to a PermissionScope against the execution context.
   */
  evaluateScopeConditions(
    scope: PermissionScope,
    source: 'required' | 'granted',
    context: PermissionEvaluationContext = {}
  ): readonly FailedConditionDetail[] {
    if (!scope.conditions || Object.keys(scope.conditions).length === 0) {
      return [];
    }

    const failures: FailedConditionDetail[] = [];
    for (const [key, expectedValue] of Object.entries(scope.conditions)) {
      const predicate = this.conditionPredicates.get(key);
      let passed: boolean;
      if (predicate) {
        passed = Boolean(predicate(expectedValue, scope, context));
      } else if (Array.isArray(expectedValue)) {
        const actual = getContextAttribute(context, key);
        passed = actual !== undefined && expectedValue.includes(actual);
      } else {
        const actual = getContextAttribute(context, key);
        passed = actual === expectedValue;
      }

      if (!passed) {
        failures.push({
          scope: scope.scope,
          conditionKey: key,
          expectedValue,
          source,
          reason: `Condition "${key}" (${String(expectedValue)}) was not satisfied on ${source} scope "${scope.scope}".`,
        });
      }
    }
    return failures;
  }

  /**
   * Checks a single required PermissionScope against the granted scopes and context.
   */
  checkPermission(
    required: PermissionScope,
    grantedScopes: readonly PermissionScope[],
    context: PermissionEvaluationContext = {}
  ): PermissionCheckResult {
    const structuralMatches = grantedScopes.filter((grant) =>
      this.scopeMatches(required, grant)
    );

    if (structuralMatches.length === 0) {
      return {
        required,
        allowed: false,
        failedConditions: [],
        reason: `Missing scope "${required.scope}" for actions [${required.actions.join(', ')}]${
          required.resource ? ` on resource "${required.resource}"` : ''
        }.`,
      };
    }

    const reqConditionFailures = this.evaluateScopeConditions(required, 'required', context);
    if (reqConditionFailures.length > 0) {
      return {
        required,
        allowed: false,
        failedConditions: reqConditionFailures,
        reason: reqConditionFailures.map((f) => f.reason).join(' '),
      };
    }

    const allGrantFailures: FailedConditionDetail[] = [];
    for (const grant of structuralMatches) {
      const grantFailures = this.evaluateScopeConditions(grant, 'granted', context);
      if (grantFailures.length === 0) {
        return {
          required,
          allowed: true,
          matchedGrant: grant,
          failedConditions: [],
          reason: `Authorized via granted scope "${grant.scope}".`,
        };
      }
      allGrantFailures.push(...grantFailures);
    }

    return {
      required,
      allowed: false,
      failedConditions: allGrantFailures,
      reason: allGrantFailures.map((f) => f.reason).join(' '),
    };
  }

  /**
   * Filters a list of granted scopes down to those whose conditions pass in the current context.
   */
  filterGrantedScopes(
    grantedScopes: readonly PermissionScope[],
    context: PermissionEvaluationContext = {}
  ): readonly PermissionScope[] {
    return grantedScopes.filter(
      (scope) => this.evaluateScopeConditions(scope, 'granted', context).length === 0
    );
  }

  /**
   * Evaluates a full list of required permissions against granted scopes and context.
   */
  evaluatePermissions(
    requiredScopes: readonly PermissionScope[],
    grantedScopes: readonly PermissionScope[],
    context: PermissionEvaluationContext = {}
  ): PermissionsEvaluationResult {
    const results: PermissionCheckResult[] = [];
    const missingPermissions: PermissionScope[] = [];
    const failedConditions: FailedConditionDetail[] = [];

    for (const req of requiredScopes) {
      const res = this.checkPermission(req, grantedScopes, context);
      results.push(res);
      if (!res.allowed) {
        missingPermissions.push(req);
        failedConditions.push(...res.failedConditions);
      }
    }

    const grantedEffectiveScopes = this.filterGrantedScopes(grantedScopes, context);
    const authorized = missingPermissions.length === 0;
    const summary = authorized
      ? `All ${requiredScopes.length} required permission(s) authorized.`
      : `Denied: ${missingPermissions.length} of ${requiredScopes.length} required permission(s) failed (${results
          .filter((r) => !r.allowed)
          .map((r) => r.reason)
          .join('; ')}).`;

    return {
      authorized,
      results,
      missingPermissions,
      failedConditions,
      grantedEffectiveScopes,
      summary,
    };
  }

  /**
   * Authorizes an EngineManifest's requiredPermissions before execution.
   */
  authorizeManifest(
    manifest: EngineManifest,
    grantedScopes: readonly PermissionScope[],
    context: PermissionEvaluationContext = {}
  ): ManifestAuthorizationResult {
    const evaluation = this.evaluatePermissions(
      manifest.requiredPermissions,
      grantedScopes,
      context
    );
    return {
      engineId: manifest.engineId,
      authorized: evaluation.authorized,
      evaluation,
    };
  }

  /**
   * Partitions EngineManifests into authorized vs denied lists before execution.
   */
  filterAuthorizedManifests(
    manifests: readonly EngineManifest[],
    grantedScopes: readonly PermissionScope[],
    context: PermissionEvaluationContext = {}
  ): {
    readonly authorized: readonly EngineManifest[];
    readonly denied: readonly ManifestAuthorizationResult[];
  } {
    const authorized: EngineManifest[] = [];
    const denied: ManifestAuthorizationResult[] = [];

    for (const manifest of manifests) {
      const result = this.authorizeManifest(manifest, grantedScopes, context);
      if (result.authorized) {
        authorized.push(manifest);
      } else {
        denied.push(result);
      }
    }

    return { authorized, denied };
  }
}

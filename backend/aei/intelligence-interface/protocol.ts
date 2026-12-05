/**
 * Nexora AEI — Intelligence Interface Protocol & Utilities
 *
 * Provides envelope creation, strict structural validation, capability
 * negotiation, and dynamic weight normalization with clear error messages.
 */

import { randomUUID } from 'node:crypto';
import { AEI_MESSAGE_KINDS } from './types.ts';
import type {
  AEIMessageEnvelope,
  AEIMessageKind,
  AEIRequest,
  EngineCapability,
  EngineManifest,
  MetadataMap,
  PermissionScope,
  UnitInterval,
  WeightMap,
} from './types.ts';

export const AEI_PROTOCOL_VERSION = '1.0.0';

const VALID_MESSAGE_KINDS: ReadonlySet<string> = new Set(Object.values(AEI_MESSAGE_KINDS));

export interface CreateEnvelopeInput<TPayload = unknown> {
  readonly kind: AEIMessageKind;
  readonly topic: string;
  readonly source: string;
  readonly payload: TPayload;
  readonly target?: string;
  readonly envelopeId?: string;
  readonly protocolVersion?: string;
  readonly correlationId?: string;
  readonly causationId?: string;
  readonly timestamp?: string;
  readonly ttlMs?: number;
  readonly metadata?: MetadataMap;
}

export type EnvelopeValidationResult<TPayload = unknown> =
  | {
      readonly valid: true;
      readonly envelope: AEIMessageEnvelope<TPayload>;
      readonly errors: readonly [];
    }
  | {
      readonly valid: false;
      readonly errors: readonly string[];
    };

export interface NormalizeWeightsOptions {
  /** Allow empty maps or maps with all entries dropped (default: true). */
  readonly allowEmpty?: boolean;
  /** Drop zero or negative entries instead of throwing on negatives (default: false). */
  readonly dropNonPositive?: boolean;
}

export interface CapabilityNegotiationOptions {
  /** Granted permissions for the current execution context; if provided, engines missing permissions are rejected. */
  readonly grantedPermissions?: readonly PermissionScope[];
  /** Minimum dynamic match score in [0, 1] required for selection (default: 0.1). */
  readonly minScore?: UnitInterval;
  /** Maximum number of matching engines to select. */
  readonly maxEngines?: number;
}

export interface CapabilityMatch {
  readonly engineId: string;
  readonly manifest: EngineManifest;
  readonly matchedCapabilities: readonly EngineCapability[];
  readonly score: UnitInterval;
  readonly rationale: string;
}

export interface RejectedEngine {
  readonly engineId: string;
  readonly reason: string;
  readonly missingPermissions?: readonly PermissionScope[];
}

export interface CapabilityNegotiationResult {
  readonly requestId: string;
  readonly satisfied: boolean;
  readonly matches: readonly CapabilityMatch[];
  readonly selectedEngineIds: readonly string[];
  readonly rejectedEngines: readonly RejectedEngine[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Clamps a numeric value to the unit interval [0, 1].
 * Throws a RangeError on NaN or non-finite values unless a finite fallback is provided.
 */
export function clampUnit(value: number, fallback?: number): UnitInterval {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    if (fallback !== undefined && typeof fallback === 'number' && Number.isFinite(fallback)) {
      return clampUnit(fallback);
    }
    throw new RangeError(`clampUnit expected a finite number, received: ${String(value)}.`);
  }
  if (value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return value;
}

/**
 * Normalizes an open-ended WeightMap so non-empty entries sum to 1.
 * Rejects non-finite or negative weights (unless `dropNonPositive` is enabled) with clear errors.
 */
export function normalizeWeights(
  weights: WeightMap,
  options: NormalizeWeightsOptions = {}
): WeightMap {
  if (!isPlainObject(weights)) {
    throw new TypeError('normalizeWeights expected a plain object mapping keys to numeric weights.');
  }

  const allowEmpty = options.allowEmpty ?? true;
  const dropNonPositive = options.dropNonPositive ?? false;

  const validEntries: Array<[string, number]> = [];
  let sum = 0;

  for (const [key, rawValue] of Object.entries(weights)) {
    if (key.trim().length === 0) {
      throw new TypeError('normalizeWeights cannot accept empty or whitespace-only weight keys.');
    }
    if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
      throw new TypeError(
        `Weight for "${key}" must be a finite number, received: ${String(rawValue)}.`
      );
    }
    if (rawValue < 0) {
      if (dropNonPositive) {
        continue;
      }
      throw new RangeError(`Weight for "${key}" cannot be negative (${rawValue}).`);
    }
    if (rawValue === 0 && dropNonPositive) {
      continue;
    }
    validEntries.push([key, rawValue]);
    sum += rawValue;
  }

  if (validEntries.length === 0) {
    if (!allowEmpty) {
      throw new RangeError('normalizeWeights requires at least one positive weight entry.');
    }
    return {};
  }

  const normalized: WeightMap = {};
  if (sum === 0) {
    const uniformWeight = 1 / validEntries.length;
    for (const [key] of validEntries) {
      normalized[key] = uniformWeight;
    }
    return normalized;
  }

  for (const [key, value] of validEntries) {
    normalized[key] = value / sum;
  }
  return normalized;
}

/**
 * Structurally validates an AEIMessageEnvelope and reports clear field-level errors.
 */
export function validateEnvelope<TPayload = unknown>(
  envelope: unknown
): EnvelopeValidationResult<TPayload> {
  if (!isPlainObject(envelope)) {
    return {
      valid: false,
      errors: ['Envelope must be a non-null plain object.'],
    };
  }

  const errors: string[] = [];

  if (!isNonEmptyString(envelope.envelopeId)) {
    errors.push("Envelope field 'envelopeId' must be a non-empty string.");
  }

  if (!isNonEmptyString(envelope.protocolVersion)) {
    errors.push("Envelope field 'protocolVersion' must be a non-empty string.");
  }

  if (typeof envelope.kind !== 'string' || !VALID_MESSAGE_KINDS.has(envelope.kind)) {
    errors.push(
      `Envelope field 'kind' must be one of [${Array.from(VALID_MESSAGE_KINDS).join(', ')}], received: ${String(envelope.kind)}.`
    );
  }

  if (!isNonEmptyString(envelope.topic)) {
    errors.push("Envelope field 'topic' must be a non-empty string.");
  }

  if (!isNonEmptyString(envelope.source)) {
    errors.push("Envelope field 'source' must be a non-empty string.");
  }

  if (envelope.target !== undefined && !isNonEmptyString(envelope.target)) {
    errors.push("Envelope field 'target', when provided, must be a non-empty string.");
  }

  if (!isNonEmptyString(envelope.correlationId)) {
    errors.push("Envelope field 'correlationId' must be a non-empty string.");
  }

  if (envelope.causationId !== undefined && !isNonEmptyString(envelope.causationId)) {
    errors.push("Envelope field 'causationId', when provided, must be a non-empty string.");
  }

  if (!isNonEmptyString(envelope.timestamp) || Number.isNaN(Date.parse(envelope.timestamp))) {
    errors.push("Envelope field 'timestamp' must be a valid ISO-8601 date string.");
  }

  if (
    envelope.ttlMs !== undefined &&
    (typeof envelope.ttlMs !== 'number' || !Number.isFinite(envelope.ttlMs) || envelope.ttlMs <= 0)
  ) {
    errors.push("Envelope field 'ttlMs', when provided, must be a positive finite number.");
  }

  if (!('payload' in envelope) || envelope.payload === undefined) {
    errors.push("Envelope field 'payload' is required and must not be undefined.");
  }

  if (envelope.metadata !== undefined && !isPlainObject(envelope.metadata)) {
    errors.push("Envelope field 'metadata', when provided, must be a plain object.");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    envelope: envelope as unknown as AEIMessageEnvelope<TPayload>,
    errors: [],
  };
}

/**
 * Creates a validated AEIMessageEnvelope with defaults for IDs, protocol version, and timestamp.
 * Throws a TypeError with field-level details if the resulting envelope is invalid.
 */
export function createEnvelope<TPayload>(
  input: CreateEnvelopeInput<TPayload>
): AEIMessageEnvelope<TPayload> {
  if (!isPlainObject(input)) {
    throw new TypeError('createEnvelope expected an input object.');
  }

  const candidate: AEIMessageEnvelope<TPayload> = {
    envelopeId: input.envelopeId ?? randomUUID(),
    protocolVersion: input.protocolVersion ?? AEI_PROTOCOL_VERSION,
    kind: input.kind,
    topic: typeof input.topic === 'string' ? input.topic.trim() : (input.topic as string),
    source: typeof input.source === 'string' ? input.source.trim() : (input.source as string),
    ...(input.target !== undefined ? { target: input.target } : {}),
    correlationId: input.correlationId ?? randomUUID(),
    ...(input.causationId !== undefined ? { causationId: input.causationId } : {}),
    timestamp: input.timestamp ?? new Date().toISOString(),
    ...(input.ttlMs !== undefined ? { ttlMs: input.ttlMs } : {}),
    payload: input.payload,
    ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
  };

  const validation = validateEnvelope<TPayload>(candidate);
  if (!validation.valid) {
    throw new TypeError(`Invalid AEI message envelope: ${validation.errors.join(' ')}`);
  }

  return validation.envelope;
}

/**
 * Matches a dot-delimited topic or intent pattern (supports exact, `prefix.*`, and `*`).
 */
export function matchesPattern(pattern: string, value: string): boolean {
  const normalizedPattern = pattern.trim();
  const normalizedValue = value.trim();
  if (normalizedPattern.length === 0 || normalizedValue.length === 0) {
    return false;
  }
  if (normalizedPattern === '*' || normalizedPattern === normalizedValue) {
    return true;
  }
  if (normalizedPattern.endsWith('.*')) {
    const prefix = normalizedPattern.slice(0, -2);
    return normalizedValue === prefix || normalizedValue.startsWith(`${prefix}.`);
  }
  return false;
}

function findMissingPermissions(
  required: readonly PermissionScope[],
  granted: readonly PermissionScope[] | undefined
): readonly PermissionScope[] {
  if (granted === undefined) {
    return [];
  }

  const missing: PermissionScope[] = [];
  for (const req of required) {
    const satisfied = granted.some((grant) => {
      const scopeMatches = grant.scope === '*' || matchesPattern(grant.scope, req.scope);
      if (!scopeMatches) {
        return false;
      }
      if (req.resource !== undefined && grant.resource !== undefined && grant.resource !== '*' && grant.resource !== req.resource) {
        return false;
      }
      if (grant.actions.includes('admin')) {
        return true;
      }
      return req.actions.every((action) => grant.actions.includes(action));
    });

    if (!satisfied) {
      missing.push(req);
    }
  }
  return missing;
}

function scoreCapabilityAgainstRequest(
  capability: EngineCapability,
  manifest: EngineManifest,
  request: AEIRequest
): number {
  const action = request.intent.action;

  // 1. Intent match score
  let intentScore = 0;
  for (const pattern of capability.supportedIntents) {
    if (pattern === action) {
      intentScore = Math.max(intentScore, 1);
    } else if (pattern !== '*' && matchesPattern(pattern, action)) {
      intentScore = Math.max(intentScore, 0.8);
    } else if (pattern === '*') {
      intentScore = Math.max(intentScore, 0.45);
    }
  }

  // Also check weighted intent facets if primary action didn't match directly
  const facetEntries = Object.entries(request.intent.facetWeights ?? {});
  if (intentScore === 0 && facetEntries.length > 0) {
    let facetSum = 0;
    let matchedFacetWeight = 0;
    for (const [facet, weight] of facetEntries) {
      if (weight <= 0) continue;
      facetSum += weight;
      const matchesFacet = capability.supportedIntents.some((pattern) => matchesPattern(pattern, facet));
      if (matchesFacet) {
        matchedFacetWeight += weight;
      }
    }
    if (facetSum > 0 && matchedFacetWeight > 0) {
      intentScore = 0.7 * (matchedFacetWeight / facetSum);
    }
  }

  if (intentScore === 0) {
    return 0;
  }

  // 2. Domain alignment score
  const requestedDomains = request.intent.domains.map((d) => d.toLowerCase());
  const capTags = new Set([
    capability.domain.toLowerCase(),
    ...(capability.tags ?? []).map((t) => t.toLowerCase()),
    ...(manifest.tags ?? []).map((t) => t.toLowerCase()),
  ]);

  let domainScore = requestedDomains.length === 0 ? 0.5 : 0;
  if (requestedDomains.length > 0) {
    let domainMatches = 0;
    for (const domain of requestedDomains) {
      if (capTags.has(domain) || capTags.has('*')) {
        domainMatches += 1;
      }
    }
    domainScore = domainMatches / requestedDomains.length;
  }

  // 3. Preference boost
  const preferred = request.preferredCapabilities ?? [];
  const preferenceBoost =
    preferred.includes(capability.id) || preferred.includes(manifest.engineId) ? 0.15 : 0;

  const basePriority = clampUnit(capability.basePriority, 0.5);
  const rawScore = intentScore * 0.55 + domainScore * 0.25 + basePriority * 0.2 + preferenceBoost;

  return clampUnit(rawScore);
}

/**
 * Dynamically negotiates and ranks engine manifests against an AEIRequest's intent,
 * domains, capability preferences, and permission scopes.
 */
export function negotiateCapabilities(
  request: AEIRequest,
  manifests: readonly EngineManifest[],
  options: CapabilityNegotiationOptions = {}
): CapabilityNegotiationResult {
  if (!isPlainObject(request) || !isNonEmptyString(request.requestId)) {
    throw new TypeError('negotiateCapabilities requires a valid AEIRequest with a non-empty requestId.');
  }
  if (!isPlainObject(request.intent) || !isNonEmptyString(request.intent.action)) {
    throw new TypeError('negotiateCapabilities requires request.intent.action to be a non-empty string.');
  }
  if (!Array.isArray(manifests)) {
    throw new TypeError('negotiateCapabilities expected manifests to be an array.');
  }

  const minScore = options.minScore !== undefined ? clampUnit(options.minScore) : 0.1;
  const matches: CapabilityMatch[] = [];
  const rejectedEngines: RejectedEngine[] = [];

  for (const manifest of manifests) {
    const missingPermissions = findMissingPermissions(
      manifest.requiredPermissions,
      options.grantedPermissions
    );

    if (missingPermissions.length > 0) {
      const missingDesc = missingPermissions
        .map((p) => `${p.scope}[${p.actions.join(',')}]`)
        .join(', ');
      rejectedEngines.push({
        engineId: manifest.engineId,
        reason: `Missing required permissions: ${missingDesc}.`,
        missingPermissions,
      });
      continue;
    }

    const matchedCaps: Array<{ capability: EngineCapability; score: number }> = [];
    for (const capability of manifest.capabilities) {
      const capScore = scoreCapabilityAgainstRequest(capability, manifest, request);
      if (capScore >= minScore) {
        matchedCaps.push({ capability, score: capScore });
      }
    }

    if (matchedCaps.length === 0) {
      rejectedEngines.push({
        engineId: manifest.engineId,
        reason: `No capability matched intent "${request.intent.action}" above minScore ${minScore}.`,
      });
      continue;
    }

    matchedCaps.sort((a, b) => b.score - a.score);
    const bestScore = matchedCaps[0].score;
    const matchedCapabilities = matchedCaps.map((entry) => entry.capability);

    matches.push({
      engineId: manifest.engineId,
      manifest,
      matchedCapabilities,
      score: bestScore,
      rationale: `Matched ${matchedCapabilities.length} capability(ies) [${matchedCapabilities.map((c) => c.id).join(', ')}] with top score ${bestScore.toFixed(3)}.`,
    });
  }

  matches.sort((a, b) => b.score - a.score);

  const limitedMatches =
    options.maxEngines !== undefined && options.maxEngines >= 0
      ? matches.slice(0, options.maxEngines)
      : matches;

  return {
    requestId: request.requestId,
    satisfied: limitedMatches.length > 0,
    matches: limitedMatches,
    selectedEngineIds: limitedMatches.map((m) => m.engineId),
    rejectedEngines,
  };
}

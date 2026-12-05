/**
 * Nexora AEI — Engine Registry, Telemetry & Circuit Breakers
 *
 * Manages registered IntelligenceEngine instances, validates EngineManifests,
 * tracks rolling performance telemetry (EMA latency, p95 latency, quality,
 * confidence, success/failure/timeout counts), manages per-engine circuit
 * breakers (closed / open / half_open), and maintains adaptive routing weights.
 */

import { CIRCUIT_STATES, clampUnit } from '../intelligence-interface/index.ts';
import type {
  CircuitState,
  EngineCapability,
  EngineManifest,
  EnginePerformanceStats,
  FeedbackEvent,
  IntelligenceEngine,
  PermissionScope,
  UnitInterval,
} from '../intelligence-interface/index.ts';

const VALID_PERMISSION_ACTIONS: ReadonlySet<string> = new Set([
  'read',
  'write',
  'execute',
  'emit',
  'admin',
]);

const NEGATIVE_FEEDBACK_KINDS: ReadonlySet<string> = new Set([
  'dismissed',
  'rejected',
  'negative',
  'not_helpful',
  'irrelevant',
  'too_hard',
  'too_easy',
  'inaccurate',
  'error',
]);

export interface CircuitBreakerConfig {
  readonly failureThresholdToOpenCircuit: number;
  readonly circuitResetTimeoutMs: number;
}

export interface EngineRegistryOptions {
  readonly failureThresholdToOpenCircuit?: number;
  readonly circuitResetTimeoutMs?: number;
  readonly emaAlpha?: number;
  readonly latencyWindowSize?: number;
  readonly minAdaptiveWeight?: number;
  readonly maxAdaptiveWeight?: number;
  readonly feedbackLearningRate?: number;
  readonly now?: () => number;
}

export interface RegisterEngineOptions {
  readonly replace?: boolean;
  readonly initialWeight?: number;
}

export interface EngineOutcomeRecord {
  readonly status: 'ok' | 'partial' | 'skipped' | 'timeout' | 'error';
  readonly durationMs: number;
  readonly qualityScore?: UnitInterval;
  readonly confidence?: UnitInterval;
  readonly timestamp?: string;
}

export interface EngineCircuitSnapshot {
  readonly engineId: string;
  readonly state: CircuitState;
  readonly consecutiveFailures: number;
  readonly openedAtMs?: number;
  readonly lastFailureAtMs?: number;
  readonly lastSuccessAtMs?: number;
  readonly nextRetryAtMs?: number;
  readonly halfOpenProbeInFlight: boolean;
}

export interface CircuitAvailability {
  readonly available: boolean;
  readonly state: CircuitState;
  readonly nextRetryAtMs?: number;
  readonly reason?: string;
}

export interface ExecutionRecordResult {
  readonly stats: EnginePerformanceStats;
  readonly circuitState: CircuitState;
  readonly circuitOpened: boolean;
  readonly circuitClosed: boolean;
}

interface MutableCircuitState {
  state: CircuitState;
  consecutiveFailures: number;
  openedAtMs?: number;
  lastFailureAtMs?: number;
  lastSuccessAtMs?: number;
  halfOpenProbeInFlight: boolean;
}

interface MutableEngineEntry {
  engine: IntelligenceEngine;
  stats: {
    engineId: string;
    totalExecutions: number;
    successCount: number;
    failureCount: number;
    timeoutCount: number;
    averageLatencyMs: number;
    p95LatencyMs: number;
    averageQualityScore: UnitInterval;
    averageConfidence: UnitInterval;
    qualitySamples: number;
    confidenceSamples: number;
    lastExecutedAt?: string;
  };
  latencyWindow: number[];
  circuit: MutableCircuitState;
  adaptiveWeight: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateCapability(capability: EngineCapability, index: number): void {
  if (!isPlainObject(capability)) {
    throw new TypeError(`EngineManifest.capabilities[${index}] must be a plain object.`);
  }
  if (!isNonEmptyString(capability.id)) {
    throw new TypeError(`EngineManifest.capabilities[${index}].id must be a non-empty string.`);
  }
  if (!isNonEmptyString(capability.domain)) {
    throw new TypeError(`EngineManifest.capabilities[${index}].domain must be a non-empty string.`);
  }
  if (!isNonEmptyString(capability.description)) {
    throw new TypeError(`EngineManifest.capabilities[${index}].description must be a non-empty string.`);
  }
  if (!Array.isArray(capability.supportedIntents) || capability.supportedIntents.length === 0) {
    throw new TypeError(
      `EngineManifest.capabilities[${index}].supportedIntents must be a non-empty array.`
    );
  }
  for (let i = 0; i < capability.supportedIntents.length; i += 1) {
    if (!isNonEmptyString(capability.supportedIntents[i])) {
      throw new TypeError(
        `EngineManifest.capabilities[${index}].supportedIntents[${i}] must be a non-empty string.`
      );
    }
  }
  if (
    typeof capability.basePriority !== 'number' ||
    !Number.isFinite(capability.basePriority) ||
    capability.basePriority < 0 ||
    capability.basePriority > 1
  ) {
    throw new RangeError(
      `EngineManifest.capabilities[${index}].basePriority must be a finite number in [0, 1].`
    );
  }
}

function validatePermissionScope(scope: PermissionScope, index: number): void {
  if (!isPlainObject(scope)) {
    throw new TypeError(`EngineManifest.requiredPermissions[${index}] must be a plain object.`);
  }
  if (!isNonEmptyString(scope.scope)) {
    throw new TypeError(
      `EngineManifest.requiredPermissions[${index}].scope must be a non-empty string.`
    );
  }
  if (!Array.isArray(scope.actions) || scope.actions.length === 0) {
    throw new TypeError(
      `EngineManifest.requiredPermissions[${index}].actions must be a non-empty array.`
    );
  }
  for (const action of scope.actions) {
    if (typeof action !== 'string' || !VALID_PERMISSION_ACTIONS.has(action)) {
      throw new TypeError(
        `EngineManifest.requiredPermissions[${index}] has invalid action "${String(action)}".`
      );
    }
  }
}

/**
 * Validates an EngineManifest structurally and throws descriptive errors on invalid fields.
 */
export function validateEngineManifest(manifest: EngineManifest): void {
  if (!isPlainObject(manifest)) {
    throw new TypeError('EngineManifest must be a non-null plain object.');
  }
  if (!isNonEmptyString(manifest.engineId)) {
    throw new TypeError("EngineManifest field 'engineId' must be a non-empty string.");
  }
  if (!isNonEmptyString(manifest.name)) {
    throw new TypeError("EngineManifest field 'name' must be a non-empty string.");
  }
  if (!isNonEmptyString(manifest.version)) {
    throw new TypeError("EngineManifest field 'version' must be a non-empty string.");
  }
  if (!isNonEmptyString(manifest.description)) {
    throw new TypeError("EngineManifest field 'description' must be a non-empty string.");
  }
  if (!Array.isArray(manifest.capabilities) || manifest.capabilities.length === 0) {
    throw new TypeError('EngineManifest.capabilities must be a non-empty array.');
  }
  manifest.capabilities.forEach((cap, index) => validateCapability(cap, index));

  if (!Array.isArray(manifest.requiredPermissions)) {
    throw new TypeError('EngineManifest.requiredPermissions must be an array.');
  }
  manifest.requiredPermissions.forEach((perm, index) => validatePermissionScope(perm, index));

  if (
    typeof manifest.defaultTimeoutMs !== 'number' ||
    !Number.isFinite(manifest.defaultTimeoutMs) ||
    manifest.defaultTimeoutMs <= 0
  ) {
    throw new RangeError('EngineManifest.defaultTimeoutMs must be a positive finite number.');
  }
  if (
    manifest.maxConcurrency !== undefined &&
    (!Number.isInteger(manifest.maxConcurrency) || manifest.maxConcurrency <= 0)
  ) {
    throw new RangeError('EngineManifest.maxConcurrency must be a positive integer when provided.');
  }
}

/**
 * Computes the 95th percentile from an array of numeric latency samples.
 */
export function computeP95(samples: readonly number[]): number {
  if (samples.length === 0) {
    return 0;
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.max(0, Math.ceil(0.95 * sorted.length) - 1);
  return sorted[idx];
}

/**
 * Converts a FeedbackEvent into a signed valence in [-1, 1], supporting both
 * [-1, 1] and [0, 1] rating conventions as well as negative feedback kinds.
 */
export function computeFeedbackValence(feedback: FeedbackEvent): number {
  const rawScore = Number.isFinite(feedback.score) ? feedback.score : 0;
  const kindNormalized = feedback.kind.trim().toLowerCase();

  if (rawScore < 0) {
    return Math.max(-1, rawScore);
  }
  if (rawScore <= 1 && NEGATIVE_FEEDBACK_KINDS.has(kindNormalized)) {
    return -Math.max(0.25, 1 - rawScore);
  }
  if (rawScore <= 1) {
    return Math.max(-1, Math.min(1, (rawScore - 0.5) * 2));
  }
  return 1;
}

/**
 * Registry holding IntelligenceEngine instances, rolling performance telemetry,
 * per-engine circuit breakers, and adaptive routing weights.
 */
export class EngineRegistry {
  private readonly entries: Map<string, MutableEngineEntry> = new Map();
  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;
  private readonly emaAlpha: number;
  private readonly latencyWindowSize: number;
  private readonly minAdaptiveWeight: number;
  private readonly maxAdaptiveWeight: number;
  private readonly feedbackLearningRate: number;
  private readonly now: () => number;

  constructor(options: EngineRegistryOptions = {}) {
    const threshold = options.failureThresholdToOpenCircuit ?? 3;
    const resetMs = options.circuitResetTimeoutMs ?? 30_000;
    const alpha = options.emaAlpha ?? 0.25;
    const windowSize = options.latencyWindowSize ?? 50;
    const minWeight = options.minAdaptiveWeight ?? 0.1;
    const maxWeight = options.maxAdaptiveWeight ?? 2.5;
    const learningRate = options.feedbackLearningRate ?? 0.25;

    if (!Number.isInteger(threshold) || threshold <= 0) {
      throw new RangeError('failureThresholdToOpenCircuit must be a positive integer.');
    }
    if (!Number.isFinite(resetMs) || resetMs <= 0) {
      throw new RangeError('circuitResetTimeoutMs must be a positive finite number.');
    }
    if (!Number.isFinite(alpha) || alpha <= 0 || alpha > 1) {
      throw new RangeError('emaAlpha must be in (0, 1].');
    }
    if (!Number.isInteger(windowSize) || windowSize <= 0) {
      throw new RangeError('latencyWindowSize must be a positive integer.');
    }
    if (!Number.isFinite(minWeight) || minWeight <= 0 || maxWeight < minWeight) {
      throw new RangeError('Invalid adaptive weight bounds.');
    }
    if (!Number.isFinite(learningRate) || learningRate <= 0) {
      throw new RangeError('feedbackLearningRate must be a positive finite number.');
    }

    this.failureThreshold = threshold;
    this.resetTimeoutMs = resetMs;
    this.emaAlpha = alpha;
    this.latencyWindowSize = windowSize;
    this.minAdaptiveWeight = minWeight;
    this.maxAdaptiveWeight = maxWeight;
    this.feedbackLearningRate = learningRate;
    this.now = options.now ?? (() => Date.now());
  }

  register(engine: IntelligenceEngine, options: RegisterEngineOptions = {}): void {
    if (!isPlainObject(engine)) {
      throw new TypeError('EngineRegistry.register requires an IntelligenceEngine instance.');
    }
    validateEngineManifest(engine.manifest);
    if (typeof engine.assessRelevance !== 'function') {
      throw new TypeError(
        `Engine "${engine.manifest.engineId}" must implement assessRelevance(request, context).`
      );
    }
    if (typeof engine.execute !== 'function') {
      throw new TypeError(
        `Engine "${engine.manifest.engineId}" must implement execute(context).`
      );
    }

    const engineId = engine.manifest.engineId;
    if (this.entries.has(engineId) && !options.replace) {
      throw new Error(`Engine "${engineId}" is already registered.`);
    }

    const initialWeight = this.clampAdaptiveWeight(options.initialWeight ?? 1);
    const existing = this.entries.get(engineId);
    if (existing && options.replace) {
      existing.engine = engine;
      if (options.initialWeight !== undefined) {
        existing.adaptiveWeight = initialWeight;
      }
      return;
    }

    this.entries.set(engineId, {
      engine,
      stats: {
        engineId,
        totalExecutions: 0,
        successCount: 0,
        failureCount: 0,
        timeoutCount: 0,
        averageLatencyMs: 0,
        p95LatencyMs: 0,
        averageQualityScore: 0.75,
        averageConfidence: 0.75,
        qualitySamples: 0,
        confidenceSamples: 0,
      },
      latencyWindow: [],
      circuit: {
        state: CIRCUIT_STATES.CLOSED,
        consecutiveFailures: 0,
        halfOpenProbeInFlight: false,
      },
      adaptiveWeight: initialWeight,
    });
  }

  unregister(engineId: string): boolean {
    return this.entries.delete(engineId);
  }

  has(engineId: string): boolean {
    return this.entries.has(engineId);
  }

  get(engineId: string): IntelligenceEngine | undefined {
    return this.entries.get(engineId)?.engine;
  }

  list(): readonly IntelligenceEngine[] {
    return Array.from(this.entries.values(), (entry) => entry.engine);
  }

  listManifests(): readonly EngineManifest[] {
    return Array.from(this.entries.values(), (entry) => entry.engine.manifest);
  }

  getStats(engineId: string): EnginePerformanceStats | undefined {
    const entry = this.entries.get(engineId);
    if (!entry) {
      return undefined;
    }
    return this.toPublicStats(entry);
  }

  getAllStats(): Readonly<Record<string, EnginePerformanceStats>> {
    const out: Record<string, EnginePerformanceStats> = {};
    for (const [id, entry] of this.entries.entries()) {
      out[id] = this.toPublicStats(entry);
    }
    return out;
  }

  getCircuitState(
    engineId: string,
    policyOverride?: Partial<CircuitBreakerConfig>
  ): CircuitState | undefined {
    const entry = this.entries.get(engineId);
    if (!entry) {
      return undefined;
    }
    this.refreshCircuitTransition(entry, policyOverride);
    return entry.circuit.state;
  }

  getCircuitSnapshot(
    engineId: string,
    policyOverride?: Partial<CircuitBreakerConfig>
  ): EngineCircuitSnapshot | undefined {
    const entry = this.entries.get(engineId);
    if (!entry) {
      return undefined;
    }
    this.refreshCircuitTransition(entry, policyOverride);
    const resetMs = this.resolveResetTimeoutMs(policyOverride);
    const nextRetryAtMs =
      entry.circuit.state === CIRCUIT_STATES.OPEN && entry.circuit.openedAtMs !== undefined
        ? entry.circuit.openedAtMs + resetMs
        : undefined;

    return {
      engineId,
      state: entry.circuit.state,
      consecutiveFailures: entry.circuit.consecutiveFailures,
      openedAtMs: entry.circuit.openedAtMs,
      lastFailureAtMs: entry.circuit.lastFailureAtMs,
      lastSuccessAtMs: entry.circuit.lastSuccessAtMs,
      nextRetryAtMs,
      halfOpenProbeInFlight: entry.circuit.halfOpenProbeInFlight,
    };
  }

  evaluateCircuitAvailability(
    engineId: string,
    policyOverride?: Partial<CircuitBreakerConfig>
  ): CircuitAvailability {
    const entry = this.entries.get(engineId);
    if (!entry) {
      return {
        available: false,
        state: CIRCUIT_STATES.OPEN,
        reason: `Engine "${engineId}" is not registered.`,
      };
    }

    this.refreshCircuitTransition(entry, policyOverride);
    const circuit = entry.circuit;
    const resetMs = this.resolveResetTimeoutMs(policyOverride);

    if (circuit.state === CIRCUIT_STATES.OPEN) {
      const nextRetryAtMs =
        circuit.openedAtMs !== undefined ? circuit.openedAtMs + resetMs : undefined;
      return {
        available: false,
        state: CIRCUIT_STATES.OPEN,
        nextRetryAtMs,
        reason:
          nextRetryAtMs !== undefined
            ? `Circuit breaker is open until ${new Date(nextRetryAtMs).toISOString()}.`
            : 'Circuit breaker is open.',
      };
    }

    if (circuit.state === CIRCUIT_STATES.HALF_OPEN && circuit.halfOpenProbeInFlight) {
      return {
        available: false,
        state: CIRCUIT_STATES.HALF_OPEN,
        reason: 'Circuit breaker is half_open and a probe execution is already in flight.',
      };
    }

    return {
      available: true,
      state: circuit.state,
    };
  }

  /**
   * Reserves execution access, ensuring at most one concurrent probe runs in half_open state.
   */
  acquireExecutionSlot(
    engineId: string,
    policyOverride?: Partial<CircuitBreakerConfig>
  ): CircuitAvailability {
    const availability = this.evaluateCircuitAvailability(engineId, policyOverride);
    if (!availability.available) {
      return availability;
    }
    const entry = this.entries.get(engineId);
    if (entry && entry.circuit.state === CIRCUIT_STATES.HALF_OPEN) {
      entry.circuit.halfOpenProbeInFlight = true;
    }
    return availability;
  }

  releaseHalfOpenProbe(engineId: string): void {
    const entry = this.entries.get(engineId);
    if (entry) {
      entry.circuit.halfOpenProbeInFlight = false;
    }
  }

  resetCircuit(engineId: string): void {
    const entry = this.entries.get(engineId);
    if (!entry) {
      return;
    }
    entry.circuit.state = CIRCUIT_STATES.CLOSED;
    entry.circuit.consecutiveFailures = 0;
    entry.circuit.openedAtMs = undefined;
    entry.circuit.halfOpenProbeInFlight = false;
  }

  recordExecution(
    engineId: string,
    outcome: EngineOutcomeRecord,
    policyOverride?: Partial<CircuitBreakerConfig>
  ): ExecutionRecordResult {
    const entry = this.entries.get(engineId);
    if (!entry) {
      throw new Error(`Cannot record execution for unregistered engine "${engineId}".`);
    }

    if (outcome.status === 'skipped') {
      entry.circuit.halfOpenProbeInFlight = false;
      return {
        stats: this.toPublicStats(entry),
        circuitState: entry.circuit.state,
        circuitOpened: false,
        circuitClosed: false,
      };
    }

    const durationMs =
      typeof outcome.durationMs === 'number' && Number.isFinite(outcome.durationMs)
        ? Math.max(0, outcome.durationMs)
        : 0;
    const stats = entry.stats;

    stats.totalExecutions += 1;
    stats.lastExecutedAt = outcome.timestamp ?? new Date(this.now()).toISOString();

    if (outcome.status === 'ok' || outcome.status === 'partial') {
      stats.successCount += 1;
    } else if (outcome.status === 'timeout') {
      stats.timeoutCount += 1;
    } else {
      stats.failureCount += 1;
    }

    if (stats.totalExecutions === 1) {
      stats.averageLatencyMs = durationMs;
    } else {
      stats.averageLatencyMs =
        this.emaAlpha * durationMs + (1 - this.emaAlpha) * stats.averageLatencyMs;
    }

    entry.latencyWindow.push(durationMs);
    if (entry.latencyWindow.length > this.latencyWindowSize) {
      entry.latencyWindow.shift();
    }
    stats.p95LatencyMs = computeP95(entry.latencyWindow);

    if (outcome.qualityScore !== undefined) {
      const q = clampUnit(outcome.qualityScore);
      stats.qualitySamples += 1;
      stats.averageQualityScore =
        stats.qualitySamples === 1
          ? q
          : this.emaAlpha * q + (1 - this.emaAlpha) * stats.averageQualityScore;
    }

    if (outcome.confidence !== undefined) {
      const c = clampUnit(outcome.confidence);
      stats.confidenceSamples += 1;
      stats.averageConfidence =
        stats.confidenceSamples === 1
          ? c
          : this.emaAlpha * c + (1 - this.emaAlpha) * stats.averageConfidence;
    }

    // Circuit breaker transition
    const threshold = this.resolveFailureThreshold(policyOverride);
    const circuit = entry.circuit;
    const prevState = circuit.state;
    let circuitOpened = false;
    let circuitClosed = false;

    if (outcome.status === 'ok' || outcome.status === 'partial') {
      circuit.consecutiveFailures = 0;
      circuit.halfOpenProbeInFlight = false;
      circuit.lastSuccessAtMs = this.now();
      circuit.openedAtMs = undefined;
      circuit.state = CIRCUIT_STATES.CLOSED;
      if (prevState === CIRCUIT_STATES.HALF_OPEN || prevState === CIRCUIT_STATES.OPEN) {
        circuitClosed = true;
      }
    } else {
      circuit.consecutiveFailures += 1;
      circuit.halfOpenProbeInFlight = false;
      circuit.lastFailureAtMs = this.now();

      if (prevState === CIRCUIT_STATES.HALF_OPEN || circuit.consecutiveFailures >= threshold) {
        if (prevState !== CIRCUIT_STATES.OPEN) {
          circuitOpened = true;
        }
        circuit.state = CIRCUIT_STATES.OPEN;
        circuit.openedAtMs = this.now();
      }
    }

    return {
      stats: this.toPublicStats(entry),
      circuitState: circuit.state,
      circuitOpened,
      circuitClosed,
    };
  }

  getAdaptiveWeight(engineId: string): number {
    return this.entries.get(engineId)?.adaptiveWeight ?? 1;
  }

  setAdaptiveWeight(engineId: string, weight: number): number {
    const entry = this.entries.get(engineId);
    if (!entry) {
      throw new Error(`Cannot set adaptive weight for unregistered engine "${engineId}".`);
    }
    entry.adaptiveWeight = this.clampAdaptiveWeight(weight);
    return entry.adaptiveWeight;
  }

  /**
   * Adapts an engine's routing weight and rolling quality score based on learner feedback.
   */
  applyFeedback(engineId: string, feedback: FeedbackEvent): number {
    const entry = this.entries.get(engineId);
    if (!entry) {
      throw new Error(`Cannot apply feedback to unregistered engine "${engineId}".`);
    }
    const valence = computeFeedbackValence(feedback);
    const delta = valence * this.feedbackLearningRate;
    entry.adaptiveWeight = this.clampAdaptiveWeight(entry.adaptiveWeight + delta);

    const impliedQuality = clampUnit((valence + 1) / 2);
    entry.stats.qualitySamples += 1;
    entry.stats.averageQualityScore =
      entry.stats.qualitySamples === 1
        ? impliedQuality
        : this.emaAlpha * impliedQuality +
          (1 - this.emaAlpha) * entry.stats.averageQualityScore;

    return entry.adaptiveWeight;
  }

  private refreshCircuitTransition(
    entry: MutableEngineEntry,
    policyOverride?: Partial<CircuitBreakerConfig>
  ): void {
    const circuit = entry.circuit;
    if (circuit.state !== CIRCUIT_STATES.OPEN || circuit.openedAtMs === undefined) {
      return;
    }
    const resetMs = this.resolveResetTimeoutMs(policyOverride);
    if (this.now() - circuit.openedAtMs >= resetMs) {
      circuit.state = CIRCUIT_STATES.HALF_OPEN;
      circuit.halfOpenProbeInFlight = false;
    }
  }

  private resolveFailureThreshold(override?: Partial<CircuitBreakerConfig>): number {
    const value = override?.failureThresholdToOpenCircuit;
    if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
      return value;
    }
    return this.failureThreshold;
  }

  private resolveResetTimeoutMs(override?: Partial<CircuitBreakerConfig>): number {
    const value = override?.circuitResetTimeoutMs;
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return value;
    }
    return this.resetTimeoutMs;
  }

  private clampAdaptiveWeight(weight: number): number {
    if (typeof weight !== 'number' || !Number.isFinite(weight)) {
      return 1;
    }
    return Math.max(this.minAdaptiveWeight, Math.min(this.maxAdaptiveWeight, weight));
  }

  private toPublicStats(entry: MutableEngineEntry): EnginePerformanceStats {
    return {
      engineId: entry.stats.engineId,
      totalExecutions: entry.stats.totalExecutions,
      successCount: entry.stats.successCount,
      failureCount: entry.stats.failureCount,
      timeoutCount: entry.stats.timeoutCount,
      averageLatencyMs: entry.stats.averageLatencyMs,
      p95LatencyMs: entry.stats.p95LatencyMs,
      averageQualityScore: entry.stats.averageQualityScore,
      averageConfidence: entry.stats.averageConfidence,
      ...(entry.stats.lastExecutedAt !== undefined
        ? { lastExecutedAt: entry.stats.lastExecutedAt }
        : {}),
    };
  }
}

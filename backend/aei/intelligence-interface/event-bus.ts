/**
 * Nexora AEI — Typed Async Event Bus
 *
 * Supports exact topic subscriptions, prefix/wildcard listeners (`foo.*`, `*`),
 * bounded replay history, and listener isolation so a failing subscriber
 * never breaks delivery to other subscribers.
 */

import { randomUUID } from 'node:crypto';
import { createEnvelope, matchesPattern, validateEnvelope } from './protocol.ts';
import type { CreateEnvelopeInput } from './protocol.ts';
import { AEI_MESSAGE_KINDS } from './types.ts';
import type { AEIMessageEnvelope, MetadataMap } from './types.ts';

export type AEIEventHandler<TPayload = unknown> = (
  envelope: AEIMessageEnvelope<TPayload>
) => Promise<void> | void;

export interface AEIEventBusOptions {
  /** Maximum number of published envelopes retained for replay (default: 250). */
  readonly maxHistorySize?: number;
  /** Optional hook invoked when an individual subscriber throws or rejects. */
  readonly onListenerError?: (error: unknown, context: AEIListenerErrorContext) => void;
}

export interface AEIListenerErrorContext {
  readonly subscriptionId: string;
  readonly pattern: string;
  readonly envelopeId: string;
  readonly topic: string;
}

export interface AEISubscriptionReplayOptions {
  readonly limit?: number;
  readonly since?: string;
}

export interface AEISubscriptionOptions {
  /** When true or configured, replays matching historical events to the new subscriber. */
  readonly replay?: boolean | AEISubscriptionReplayOptions;
  /** Optional subscriber label for diagnostics. */
  readonly subscriberId?: string;
}

export interface AEISubscription {
  readonly id: string;
  readonly pattern: string;
  /** Resolves once any requested replay deliveries settle. */
  readonly replayComplete: Promise<void>;
  unsubscribe(): void;
}

export interface AEIPublishFailure {
  readonly subscriptionId: string;
  readonly pattern: string;
  readonly error: unknown;
}

export interface AEIPublishReport<TPayload = unknown> {
  readonly envelope: AEIMessageEnvelope<TPayload>;
  readonly deliveredCount: number;
  readonly failedCount: number;
  readonly errors: readonly AEIPublishFailure[];
}

interface InternalSubscription {
  readonly id: string;
  readonly pattern: string;
  readonly handler: AEIEventHandler<unknown>;
  active: boolean;
}

export class AEIEventBus {
  private readonly maxHistorySize: number;
  private readonly onListenerError?: (error: unknown, context: AEIListenerErrorContext) => void;
  private readonly subscriptions: Map<string, InternalSubscription> = new Map();
  private readonly history: AEIMessageEnvelope[] = [];

  constructor(options: AEIEventBusOptions = {}) {
    const maxHistory = options.maxHistorySize ?? 250;
    if (!Number.isInteger(maxHistory) || maxHistory < 0) {
      throw new RangeError(`maxHistorySize must be a non-negative integer, received: ${maxHistory}.`);
    }
    this.maxHistorySize = maxHistory;
    this.onListenerError = options.onListenerError;
  }

  /**
   * Subscribes to events matching an exact topic or wildcard pattern (`domain.*`, `*`).
   * Optionally replays matching bounded history to the new subscriber.
   */
  subscribe<TPayload = unknown>(
    pattern: string,
    handler: AEIEventHandler<TPayload>,
    options: AEISubscriptionOptions = {}
  ): AEISubscription {
    if (typeof pattern !== 'string' || pattern.trim().length === 0) {
      throw new TypeError('AEIEventBus.subscribe requires a non-empty topic pattern.');
    }
    if (typeof handler !== 'function') {
      throw new TypeError('AEIEventBus.subscribe requires a handler function.');
    }

    const normalizedPattern = pattern.trim();
    const id = options.subscriberId ?? randomUUID();

    const entry: InternalSubscription = {
      id,
      pattern: normalizedPattern,
      handler: handler as AEIEventHandler<unknown>,
      active: true,
    };
    this.subscriptions.set(id, entry);

    let replayComplete: Promise<void> = Promise.resolve();
    if (options.replay) {
      const replayOpts = typeof options.replay === 'object' ? options.replay : undefined;
      const matchingHistory = this.getHistory(normalizedPattern, replayOpts);
      if (matchingHistory.length > 0) {
        replayComplete = this.deliverReplay(entry, matchingHistory);
      }
    }

    return {
      id,
      pattern: normalizedPattern,
      replayComplete,
      unsubscribe: () => {
        entry.active = false;
        this.subscriptions.delete(id);
      },
    };
  }

  /**
   * Publishes a validated AEIMessageEnvelope to all matching active subscribers.
   * Individual listener failures are isolated and reported without aborting other listeners.
   */
  async publish<TPayload = unknown>(
    envelope: AEIMessageEnvelope<TPayload>
  ): Promise<AEIPublishReport<TPayload>> {
    const validation = validateEnvelope<TPayload>(envelope);
    if (!validation.valid) {
      throw new TypeError(`Cannot publish invalid envelope: ${validation.errors.join(' ')}`);
    }

    const validEnvelope = validation.envelope;
    this.recordHistory(validEnvelope);

    const matchingSubscriptions = Array.from(this.subscriptions.values()).filter(
      (sub) => sub.active && matchesPattern(sub.pattern, validEnvelope.topic)
    );

    const errors: AEIPublishFailure[] = [];
    let deliveredCount = 0;

    await Promise.all(
      matchingSubscriptions.map(async (sub) => {
        if (!sub.active) {
          return;
        }
        try {
          await sub.handler(validEnvelope);
          deliveredCount += 1;
        } catch (error) {
          errors.push({
            subscriptionId: sub.id,
            pattern: sub.pattern,
            error,
          });
          this.notifyListenerError(error, sub, validEnvelope);
        }
      })
    );

    return {
      envelope: validEnvelope,
      deliveredCount,
      failedCount: errors.length,
      errors,
    };
  }

  /**
   * Convenience helper to create an event envelope and publish it in one step.
   */
  async emit<TPayload = unknown>(
    topic: string,
    source: string,
    payload: TPayload,
    options: Omit<CreateEnvelopeInput<TPayload>, 'kind' | 'topic' | 'source' | 'payload'> & {
      readonly kind?: CreateEnvelopeInput<TPayload>['kind'];
      readonly metadata?: MetadataMap;
    } = {}
  ): Promise<AEIPublishReport<TPayload>> {
    const envelope = createEnvelope<TPayload>({
      kind: options.kind ?? AEI_MESSAGE_KINDS.EVENT,
      topic,
      source,
      payload,
      target: options.target,
      envelopeId: options.envelopeId,
      protocolVersion: options.protocolVersion,
      correlationId: options.correlationId,
      causationId: options.causationId,
      timestamp: options.timestamp,
      ttlMs: options.ttlMs,
      metadata: options.metadata,
    });
    return this.publish(envelope);
  }

  /**
   * Returns retained historical envelopes optionally filtered by pattern, timestamp, and limit.
   */
  getHistory(
    pattern = '*',
    options: AEISubscriptionReplayOptions = {}
  ): readonly AEIMessageEnvelope[] {
    const sinceMs = options.since !== undefined ? Date.parse(options.since) : undefined;
    if (options.since !== undefined && (sinceMs === undefined || Number.isNaN(sinceMs))) {
      throw new TypeError(`Invalid 'since' timestamp in getHistory: ${options.since}`);
    }

    let matched = this.history.filter((env) => {
      if (!matchesPattern(pattern, env.topic)) {
        return false;
      }
      if (sinceMs !== undefined && Date.parse(env.timestamp) < sinceMs) {
        return false;
      }
      return true;
    });

    if (options.limit !== undefined) {
      if (!Number.isInteger(options.limit) || options.limit < 0) {
        throw new RangeError(`Replay limit must be a non-negative integer, received: ${options.limit}.`);
      }
      matched = options.limit === 0 ? [] : matched.slice(-options.limit);
    }

    return matched;
  }

  clearHistory(): void {
    this.history.length = 0;
  }

  listenerCount(pattern?: string): number {
    if (pattern === undefined) {
      return this.subscriptions.size;
    }
    let count = 0;
    for (const sub of this.subscriptions.values()) {
      if (sub.active && matchesPattern(sub.pattern, pattern)) {
        count += 1;
      }
    }
    return count;
  }

  private recordHistory(envelope: AEIMessageEnvelope): void {
    if (this.maxHistorySize === 0) {
      return;
    }
    this.history.push(envelope);
    if (this.history.length > this.maxHistorySize) {
      this.history.splice(0, this.history.length - this.maxHistorySize);
    }
  }

  private async deliverReplay(
    subscription: InternalSubscription,
    envelopes: readonly AEIMessageEnvelope[]
  ): Promise<void> {
    for (const envelope of envelopes) {
      if (!subscription.active) {
        break;
      }
      try {
        await subscription.handler(envelope);
      } catch (error) {
        this.notifyListenerError(error, subscription, envelope);
      }
    }
  }

  private notifyListenerError(
    error: unknown,
    subscription: InternalSubscription,
    envelope: AEIMessageEnvelope
  ): void {
    if (!this.onListenerError) {
      return;
    }
    try {
      this.onListenerError(error, {
        subscriptionId: subscription.id,
        pattern: subscription.pattern,
        envelopeId: envelope.envelopeId,
        topic: envelope.topic,
      });
    } catch {
      // Prevent error callback failures from breaking listener isolation.
    }
  }
}

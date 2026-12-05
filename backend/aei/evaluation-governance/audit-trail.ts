/**
 * Nexora AEI — Immutable Governance Audit Trail
 *
 * Records frozen, tamper-resistant AuditLogEntry records with bounded
 * retention and structured query filtering.
 */

import { randomUUID } from 'node:crypto';
import type {
  AuditLogEntry,
  MetadataMap,
  PermissionScope,
} from '../intelligence-interface/index.ts';
import { deepFreezeClone } from './shared.ts';

export interface AuditTrailOptions {
  /** Maximum number of entries retained in memory (default: 1000). */
  readonly maxEntries?: number;
}

export interface CreateAuditEntryInput {
  readonly auditId?: string;
  readonly timestamp?: string;
  readonly actorId: string;
  readonly actorKind: AuditLogEntry['actorKind'];
  readonly action: string;
  readonly resource: string;
  readonly correlationId: string;
  readonly outcome: AuditLogEntry['outcome'];
  readonly permissionsChecked?: readonly PermissionScope[];
  readonly verdictId?: string;
  readonly details?: MetadataMap;
}

export interface AuditQueryFilter {
  readonly correlationId?: string;
  readonly actorId?: string;
  readonly actorKind?: AuditLogEntry['actorKind'];
  readonly action?: string;
  readonly resource?: string;
  readonly outcome?: AuditLogEntry['outcome'];
  readonly verdictId?: string;
  readonly since?: string | number;
  readonly until?: string | number;
  readonly limit?: number;
}

function parseTimestampFilter(value: string | number, label: string): number {
  const ms = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ms)) {
    throw new TypeError(`Invalid '${label}' timestamp in AuditTrail.query: ${String(value)}.`);
  }
  return ms;
}

export class AuditTrail {
  private readonly maxEntries: number;
  private readonly entries: AuditLogEntry[] = [];

  constructor(options: AuditTrailOptions = {}) {
    const maxEntries = options.maxEntries ?? 1000;
    if (!Number.isInteger(maxEntries) || maxEntries < 0) {
      throw new RangeError(`maxEntries must be a non-negative integer, received: ${maxEntries}.`);
    }
    this.maxEntries = maxEntries;
  }

  /**
   * Appends a frozen, immutable AuditLogEntry and enforces bounded retention.
   */
  record(input: CreateAuditEntryInput): AuditLogEntry {
    if (!input.actorId || input.actorId.trim().length === 0) {
      throw new TypeError('AuditTrail.record requires a non-empty actorId.');
    }
    if (!input.action || input.action.trim().length === 0) {
      throw new TypeError('AuditTrail.record requires a non-empty action.');
    }
    if (!input.resource || input.resource.trim().length === 0) {
      throw new TypeError('AuditTrail.record requires a non-empty resource.');
    }
    if (!input.correlationId || input.correlationId.trim().length === 0) {
      throw new TypeError('AuditTrail.record requires a non-empty correlationId.');
    }

    const timestamp = input.timestamp ?? new Date().toISOString();
    if (Number.isNaN(Date.parse(timestamp))) {
      throw new TypeError(`AuditTrail.record received invalid timestamp: ${timestamp}.`);
    }

    const rawEntry: AuditLogEntry = {
      auditId: input.auditId ?? randomUUID(),
      timestamp,
      actorId: input.actorId,
      actorKind: input.actorKind,
      action: input.action,
      resource: input.resource,
      correlationId: input.correlationId,
      outcome: input.outcome,
      ...(input.permissionsChecked !== undefined
        ? { permissionsChecked: input.permissionsChecked }
        : {}),
      ...(input.verdictId !== undefined ? { verdictId: input.verdictId } : {}),
      ...(input.details !== undefined ? { details: input.details } : {}),
    };

    const frozenEntry = deepFreezeClone(rawEntry);

    if (this.maxEntries > 0) {
      this.entries.push(frozenEntry);
      if (this.entries.length > this.maxEntries) {
        this.entries.splice(0, this.entries.length - this.maxEntries);
      }
    }

    return frozenEntry;
  }

  /**
   * Queries immutable audit records matching optional filters (oldest to newest;
   * when `limit` is provided, returns the most recent `limit` matching entries).
   */
  query(filter: AuditQueryFilter = {}): readonly AuditLogEntry[] {
    const sinceMs =
      filter.since !== undefined ? parseTimestampFilter(filter.since, 'since') : undefined;
    const untilMs =
      filter.until !== undefined ? parseTimestampFilter(filter.until, 'until') : undefined;

    if (filter.limit !== undefined && (!Number.isInteger(filter.limit) || filter.limit < 0)) {
      throw new RangeError(
        `AuditTrail.query limit must be a non-negative integer, received: ${filter.limit}.`
      );
    }

    const matched = this.entries.filter((entry) => {
      if (filter.correlationId !== undefined && entry.correlationId !== filter.correlationId) {
        return false;
      }
      if (filter.actorId !== undefined && entry.actorId !== filter.actorId) {
        return false;
      }
      if (filter.actorKind !== undefined && entry.actorKind !== filter.actorKind) {
        return false;
      }
      if (filter.action !== undefined && entry.action !== filter.action) {
        return false;
      }
      if (filter.resource !== undefined && entry.resource !== filter.resource) {
        return false;
      }
      if (filter.outcome !== undefined && entry.outcome !== filter.outcome) {
        return false;
      }
      if (filter.verdictId !== undefined && entry.verdictId !== filter.verdictId) {
        return false;
      }
      if (sinceMs !== undefined || untilMs !== undefined) {
        const entryMs = Date.parse(entry.timestamp);
        if (sinceMs !== undefined && entryMs < sinceMs) {
          return false;
        }
        if (untilMs !== undefined && entryMs > untilMs) {
          return false;
        }
      }
      return true;
    });

    if (filter.limit !== undefined) {
      return filter.limit === 0 ? [] : matched.slice(-filter.limit);
    }
    return matched;
  }

  getById(auditId: string): AuditLogEntry | undefined {
    return this.entries.find((e) => e.auditId === auditId);
  }

  count(): number {
    return this.entries.length;
  }

  clear(): void {
    this.entries.length = 0;
  }
}

/**
 * Internal shared utilities for Nexora AEI Evaluation & Governance.
 */

import { clampUnit, matchesPattern } from '../intelligence-interface/index.ts';
import type {
  ConstraintRule,
  MetadataMap,
  UnitInterval,
} from '../intelligence-interface/index.ts';

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Matches dot-delimited or colon-delimited hierarchical patterns
 * (e.g. `*`, `context.*`, `context:*`, exact match).
 */
export function matchesHierarchicalPattern(pattern: string, value: string): boolean {
  const normPattern = pattern.trim().replaceAll(':', '.');
  const normValue = value.trim().replaceAll(':', '.');
  return matchesPattern(normPattern, normValue);
}

/**
 * Computes normalized Shannon entropy in [0, 1] over an array of discrete labels.
 * Returns 1 when there is <= 1 item (no collapse detectable) unless `emptyValue` is overridden,
 * or 0 when multiple items collapse onto a single label.
 */
export function computeNormalizedEntropy(
  labels: readonly string[],
  options: { readonly singleItemScore?: UnitInterval; readonly emptyScore?: UnitInterval } = {}
): UnitInterval {
  if (labels.length === 0) {
    return options.emptyScore ?? 0;
  }
  const counts = new Map<string, number>();
  for (const raw of labels) {
    const label = raw.trim().toLowerCase();
    if (label.length === 0) continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const total = Array.from(counts.values()).reduce((sum, c) => sum + c, 0);
  if (total === 0) {
    return options.emptyScore ?? 0;
  }
  const uniqueCount = counts.size;
  if (uniqueCount <= 1) {
    return total <= 1 ? (options.singleItemScore ?? 1) : 0;
  }

  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / total;
    entropy -= p * Math.log2(p);
  }
  const maxEntropy = Math.log2(uniqueCount);
  if (maxEntropy <= 0) {
    return 0;
  }
  return clampUnit(entropy / maxEntropy);
}

/**
 * Evaluates a ConstraintRule against a candidate value using standard operators.
 * Returns `true` if the candidate satisfies the constraint, `false` if it violates it.
 */
export function satisfiesConstraintRule(
  rule: ConstraintRule,
  candidateValue: unknown,
  customEvaluator?: (rule: ConstraintRule, candidateValue: unknown) => boolean
): boolean {
  if (candidateValue === undefined) {
    return true;
  }

  switch (rule.operator) {
    case 'eq':
      return candidateValue === rule.value;
    case 'neq':
      return candidateValue !== rule.value;
    case 'lt':
      return typeof candidateValue === 'number' && typeof rule.value === 'number'
        ? candidateValue < rule.value
        : true;
    case 'lte':
      return typeof candidateValue === 'number' && typeof rule.value === 'number'
        ? candidateValue <= rule.value
        : true;
    case 'gt':
      return typeof candidateValue === 'number' && typeof rule.value === 'number'
        ? candidateValue > rule.value
        : true;
    case 'gte':
      return typeof candidateValue === 'number' && typeof rule.value === 'number'
        ? candidateValue >= rule.value
        : true;
    case 'in':
      if (!Array.isArray(rule.value)) return true;
      return Array.isArray(candidateValue)
        ? candidateValue.some((item) => (rule.value as unknown[]).includes(item))
        : rule.value.includes(candidateValue);
    case 'not_in':
      if (!Array.isArray(rule.value)) return true;
      return Array.isArray(candidateValue)
        ? !candidateValue.some((item) => (rule.value as unknown[]).includes(item))
        : !rule.value.includes(candidateValue);
    case 'contains': {
      if (Array.isArray(candidateValue)) {
        return candidateValue.includes(rule.value);
      }
      if (typeof candidateValue === 'string' && typeof rule.value === 'string') {
        return candidateValue.toLowerCase().includes(rule.value.toLowerCase());
      }
      return false;
    }
    case 'custom':
      return customEvaluator ? customEvaluator(rule, candidateValue) : true;
    default:
      return true;
  }
}

/**
 * Deep-clones plain JSON-compatible structures and freezes them to ensure immutability.
 */
export function deepFreezeClone<T>(value: T): T {
  if (Array.isArray(value)) {
    const cloned = value.map((item) => deepFreezeClone(item));
    return Object.freeze(cloned) as unknown as T;
  }
  if (isPlainObject(value)) {
    const cloned: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      cloned[key] = deepFreezeClone(entry);
    }
    return Object.freeze(cloned) as unknown as T;
  }
  return value;
}

/**
 * Reads a dotted path (e.g. "consents.analytics") or flat key from a MetadataMap.
 */
export function readMetadataValue(source: MetadataMap | undefined, key: string): unknown {
  if (!source) {
    return undefined;
  }
  if (key in source) {
    return source[key];
  }
  const parts = key.split('.');
  let current: unknown = source;
  for (const part of parts) {
    if (!isPlainObject(current) || !(part in current)) {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

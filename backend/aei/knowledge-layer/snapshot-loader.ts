/**
 * Nexora AEI — Schema-Driven Snapshot Loader & Record Ingester
 *
 * Domain-agnostic utilities to map arbitrary JSON/DB/catalog records into
 * `KnowledgeNode` and `KnowledgeEdge` entities via declarative mapping configs,
 * and to export/import portable `KnowledgeGraphSnapshot` payloads.
 */

import { clampUnit } from '../intelligence-interface/index.ts';
import type {
  KnowledgeEdge,
  KnowledgeGraphStats,
  KnowledgeNode,
  KnowledgeSourceAdapter,
  MetadataMap,
  WeightMap,
} from '../intelligence-interface/index.ts';
import { AdaptiveKnowledgeGraph } from './graph-store.ts';

export type FieldAccessor<TRecord, TResult> =
  | string
  | ((record: TRecord, index: number) => TResult);

export interface DerivedEdgeConfig<TRecord = Record<string, unknown>> {
  readonly targetIds: FieldAccessor<TRecord, readonly string[] | string | undefined>;
  readonly relation: string | FieldAccessor<TRecord, string>;
  readonly direction?: 'from_record_to_target' | 'from_target_to_record';
  readonly weight?: number | FieldAccessor<TRecord, number | undefined>;
  readonly confidence?: number | FieldAccessor<TRecord, number | undefined>;
  readonly bidirectional?: boolean | FieldAccessor<TRecord, boolean | undefined>;
  readonly idPrefix?: string;
}

export interface NodeMappingConfig<TRecord = Record<string, unknown>> {
  readonly id: FieldAccessor<TRecord, string>;
  readonly kind: string | FieldAccessor<TRecord, string>;
  readonly title: FieldAccessor<TRecord, string>;
  readonly summary?: FieldAccessor<TRecord, string | undefined>;
  readonly tags?: FieldAccessor<TRecord, readonly string[] | string | undefined>;
  readonly weights?: FieldAccessor<TRecord, WeightMap | undefined>;
  readonly weightFields?: Record<string, FieldAccessor<TRecord, number | undefined>>;
  readonly embedding?: FieldAccessor<TRecord, readonly number[] | undefined>;
  readonly confidence?: number | FieldAccessor<TRecord, number | undefined>;
  readonly attributes?: FieldAccessor<TRecord, MetadataMap | undefined>;
  readonly attributeFields?: readonly string[];
  readonly updatedAt?: FieldAccessor<TRecord, string | undefined>;
  readonly derivedEdges?: readonly DerivedEdgeConfig<TRecord>[];
}

export interface EdgeMappingConfig<TRecord = Record<string, unknown>> {
  readonly id?: FieldAccessor<TRecord, string | undefined>;
  readonly fromId: FieldAccessor<TRecord, string>;
  readonly toId: FieldAccessor<TRecord, string>;
  readonly relation: string | FieldAccessor<TRecord, string>;
  readonly weight?: number | FieldAccessor<TRecord, number | undefined>;
  readonly confidence?: number | FieldAccessor<TRecord, number | undefined>;
  readonly bidirectional?: boolean | FieldAccessor<TRecord, boolean | undefined>;
  readonly attributes?: FieldAccessor<TRecord, MetadataMap | undefined>;
}

export interface IngestRecordsConfig<
  TNodeRecord = Record<string, unknown>,
  TEdgeRecord = Record<string, unknown>,
> {
  readonly sourceId?: string;
  readonly targetAdapterSourceId?: string;
  readonly nodeRecords?: readonly TNodeRecord[];
  readonly nodeMapping?: NodeMappingConfig<TNodeRecord>;
  readonly edgeRecords?: readonly TEdgeRecord[];
  readonly edgeMapping?: EdgeMappingConfig<TEdgeRecord>;
}

export interface IngestRecordsResult {
  readonly nodesIngested: number;
  readonly edgesIngested: number;
  readonly nodeIds: readonly string[];
  readonly edgeIds: readonly string[];
}

export interface KnowledgeGraphSnapshot {
  readonly schemaVersion: string;
  readonly sourceId: string;
  readonly name: string;
  readonly priority: number;
  readonly exportedAt: string;
  readonly nodes: readonly KnowledgeNode[];
  readonly edges: readonly KnowledgeEdge[];
  readonly stats: KnowledgeGraphStats;
}

export interface ImportSnapshotOptions {
  readonly mode?: 'merge' | 'replace';
  readonly overrideSourceId?: string;
}

export interface ImportSnapshotResult {
  readonly schemaVersion: string;
  readonly mode: 'merge' | 'replace';
  readonly nodesImported: number;
  readonly edgesImported: number;
}

export const KNOWLEDGE_SNAPSHOT_SCHEMA_VERSION = '1.0.0';

function readPath(record: unknown, path: string): unknown {
  const segments = path.split('.');
  let current: unknown = record;
  for (const segment of segments) {
    if (current !== null && typeof current === 'object' && !Array.isArray(current)) {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return undefined;
    }
  }
  return current;
}

function resolveAccessor<TRecord, TResult>(
  record: TRecord,
  index: number,
  accessor: FieldAccessor<TRecord, TResult>
): TResult {
  if (typeof accessor === 'function') {
    return accessor(record, index);
  }
  return readPath(record, accessor) as TResult;
}

function resolveLiteralOrAccessor<TRecord, TResult>(
  record: TRecord,
  index: number,
  spec: TResult | FieldAccessor<TRecord, TResult>,
  treatStringAsFieldPath: boolean
): TResult {
  if (typeof spec === 'function') {
    return (spec as (r: TRecord, i: number) => TResult)(record, index);
  }
  if (treatStringAsFieldPath && typeof spec === 'string') {
    const lookedUp = readPath(record, spec);
    if (lookedUp !== undefined) {
      return lookedUp as TResult;
    }
  }
  return spec as TResult;
}

function normalizeStringList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }
  return [];
}

function normalizeWeightMap(raw: unknown): WeightMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: WeightMap = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      result[key] = val;
    }
  }
  return result;
}

export function mapRecordsToNodes<TRecord>(
  records: readonly TRecord[],
  mapping: NodeMappingConfig<TRecord>,
  sourceId: string
): { readonly nodes: KnowledgeNode[]; readonly derivedEdges: KnowledgeEdge[] } {
  const now = new Date().toISOString();
  const nodes: KnowledgeNode[] = [];
  const derivedEdges: KnowledgeEdge[] = [];

  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    const id = String(resolveAccessor(record, i, mapping.id) ?? '').trim();
    const kind = String(
      resolveLiteralOrAccessor(record, i, mapping.kind, true) ?? ''
    ).trim();
    const title = String(resolveAccessor(record, i, mapping.title) ?? '').trim();

    if (!id || !kind || !title) {
      throw new TypeError(
        `Record at index ${i} failed node mapping: id, kind, and title must be non-empty.`
      );
    }

    const summaryRaw = mapping.summary
      ? resolveAccessor(record, i, mapping.summary)
      : undefined;
    const summary =
      typeof summaryRaw === 'string' && summaryRaw.trim().length > 0
        ? summaryRaw.trim()
        : undefined;

    const tags = mapping.tags
      ? normalizeStringList(resolveAccessor(record, i, mapping.tags))
      : [];

    const weights: WeightMap = mapping.weights
      ? normalizeWeightMap(resolveAccessor(record, i, mapping.weights))
      : {};

    if (mapping.weightFields) {
      for (const [weightKey, accessor] of Object.entries(mapping.weightFields)) {
        const val = resolveAccessor(record, i, accessor);
        if (typeof val === 'number' && Number.isFinite(val)) {
          weights[weightKey] = val;
        }
      }
    }

    const rawEmbedding = mapping.embedding
      ? resolveAccessor(record, i, mapping.embedding)
      : undefined;
    const embedding =
      Array.isArray(rawEmbedding) &&
      rawEmbedding.every((n) => typeof n === 'number' && Number.isFinite(n))
        ? [...rawEmbedding]
        : undefined;

    const rawConfidence =
      mapping.confidence !== undefined
        ? typeof mapping.confidence === 'number'
          ? mapping.confidence
          : resolveAccessor(record, i, mapping.confidence)
        : 0.8;
    const confidence = clampUnit(typeof rawConfidence === 'number' ? rawConfidence : 0.8, 0.8);

    const attributes: MetadataMap = {};
    if (mapping.attributes) {
      const resolvedAttrs = resolveAccessor(record, i, mapping.attributes);
      if (resolvedAttrs && typeof resolvedAttrs === 'object' && !Array.isArray(resolvedAttrs)) {
        Object.assign(attributes, resolvedAttrs);
      }
    } else if (mapping.attributeFields) {
      for (const fieldPath of mapping.attributeFields) {
        const val = readPath(record, fieldPath);
        if (val !== undefined) {
          attributes[fieldPath] = val;
        }
      }
    } else if (record !== null && typeof record === 'object' && !Array.isArray(record)) {
      Object.assign(attributes, record as MetadataMap);
    }

    const updatedAtRaw = mapping.updatedAt
      ? resolveAccessor(record, i, mapping.updatedAt)
      : undefined;
    const updatedAt =
      typeof updatedAtRaw === 'string' && updatedAtRaw.trim().length > 0
        ? updatedAtRaw
        : now;

    nodes.push({
      id,
      kind,
      title,
      ...(summary !== undefined ? { summary } : {}),
      tags,
      weights,
      ...(embedding !== undefined ? { embedding } : {}),
      confidence,
      sourceId,
      attributes,
      updatedAt,
    });

    if (mapping.derivedEdges) {
      for (const edgeSpec of mapping.derivedEdges) {
        const targets = normalizeStringList(
          resolveAccessor(record, i, edgeSpec.targetIds)
        );
        const relation = String(
          resolveLiteralOrAccessor(record, i, edgeSpec.relation, false) ?? ''
        ).trim();
        if (!relation) continue;

        const rawEdgeWeight =
          edgeSpec.weight !== undefined
            ? typeof edgeSpec.weight === 'number'
              ? edgeSpec.weight
              : resolveAccessor(record, i, edgeSpec.weight)
            : 0.8;
        const rawEdgeConfidence =
          edgeSpec.confidence !== undefined
            ? typeof edgeSpec.confidence === 'number'
              ? edgeSpec.confidence
              : resolveAccessor(record, i, edgeSpec.confidence)
            : confidence;
        const bidirectional =
          edgeSpec.bidirectional !== undefined
            ? typeof edgeSpec.bidirectional === 'boolean'
              ? edgeSpec.bidirectional
              : Boolean(resolveAccessor(record, i, edgeSpec.bidirectional))
            : false;

        for (const targetId of targets) {
          const fromId =
            edgeSpec.direction === 'from_target_to_record' ? targetId : id;
          const toId =
            edgeSpec.direction === 'from_target_to_record' ? id : targetId;
          const prefix = edgeSpec.idPrefix ? `${edgeSpec.idPrefix}:` : '';
          derivedEdges.push({
            id: `${prefix}${fromId}:${relation}:${toId}`,
            fromId,
            toId,
            relation,
            weight: clampUnit(typeof rawEdgeWeight === 'number' ? rawEdgeWeight : 0.8, 0.8),
            confidence: clampUnit(
              typeof rawEdgeConfidence === 'number' ? rawEdgeConfidence : confidence,
              confidence
            ),
            ...(bidirectional ? { bidirectional: true } : {}),
          });
        }
      }
    }
  }

  return { nodes, derivedEdges };
}

export function mapRecordsToEdges<TRecord>(
  records: readonly TRecord[],
  mapping: EdgeMappingConfig<TRecord>
): KnowledgeEdge[] {
  const edges: KnowledgeEdge[] = [];

  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    const fromId = String(resolveAccessor(record, i, mapping.fromId) ?? '').trim();
    const toId = String(resolveAccessor(record, i, mapping.toId) ?? '').trim();
    const relation = String(
      resolveLiteralOrAccessor(record, i, mapping.relation, true) ?? ''
    ).trim();

    if (!fromId || !toId || !relation) {
      throw new TypeError(
        `Edge record at index ${i} failed mapping: fromId, toId, and relation must be non-empty.`
      );
    }

    const explicitId = mapping.id
      ? resolveAccessor(record, i, mapping.id)
      : undefined;
    const id =
      typeof explicitId === 'string' && explicitId.trim().length > 0
        ? explicitId.trim()
        : `${fromId}:${relation}:${toId}`;

    const rawWeight =
      mapping.weight !== undefined
        ? typeof mapping.weight === 'number'
          ? mapping.weight
          : resolveAccessor(record, i, mapping.weight)
        : 0.8;
    const rawConfidence =
      mapping.confidence !== undefined
        ? typeof mapping.confidence === 'number'
          ? mapping.confidence
          : resolveAccessor(record, i, mapping.confidence)
        : 0.8;
    const bidirectional =
      mapping.bidirectional !== undefined
        ? typeof mapping.bidirectional === 'boolean'
          ? mapping.bidirectional
          : Boolean(resolveAccessor(record, i, mapping.bidirectional))
        : false;
    const attrs = mapping.attributes
      ? resolveAccessor(record, i, mapping.attributes)
      : undefined;

    edges.push({
      id,
      fromId,
      toId,
      relation,
      weight: clampUnit(typeof rawWeight === 'number' ? rawWeight : 0.8, 0.8),
      confidence: clampUnit(typeof rawConfidence === 'number' ? rawConfidence : 0.8, 0.8),
      ...(bidirectional ? { bidirectional: true } : {}),
      ...(attrs && typeof attrs === 'object' && !Array.isArray(attrs)
        ? { attributes: attrs }
        : {}),
    });
  }

  return edges;
}

export async function ingestRecords<
  TNodeRecord = Record<string, unknown>,
  TEdgeRecord = Record<string, unknown>,
>(
  target: KnowledgeSourceAdapter,
  config: IngestRecordsConfig<TNodeRecord, TEdgeRecord>
): Promise<IngestRecordsResult> {
  const sourceId = config.sourceId ?? config.targetAdapterSourceId ?? target.sourceId;
  const nodes: KnowledgeNode[] = [];
  const edges: KnowledgeEdge[] = [];

  if (config.nodeRecords && config.nodeRecords.length > 0) {
    if (!config.nodeMapping) {
      throw new TypeError('ingestRecords requires nodeMapping when nodeRecords are provided.');
    }
    const mapped = mapRecordsToNodes(config.nodeRecords, config.nodeMapping, sourceId);
    nodes.push(...mapped.nodes);
    edges.push(...mapped.derivedEdges);
  }

  if (config.edgeRecords && config.edgeRecords.length > 0) {
    if (!config.edgeMapping) {
      throw new TypeError('ingestRecords requires edgeMapping when edgeRecords are provided.');
    }
    edges.push(...mapRecordsToEdges(config.edgeRecords, config.edgeMapping));
  }

  if (nodes.length > 0) {
    if (typeof target.upsertNodes !== 'function') {
      throw new TypeError(`Target adapter "${target.sourceId}" does not support upsertNodes.`);
    }
    await (
      target.upsertNodes as (
        items: readonly KnowledgeNode[],
        targetId?: string
      ) => Promise<void>
    )(nodes, config.targetAdapterSourceId);
  }

  if (edges.length > 0) {
    if (typeof target.upsertEdges !== 'function') {
      throw new TypeError(`Target adapter "${target.sourceId}" does not support upsertEdges.`);
    }
    await (
      target.upsertEdges as (
        items: readonly KnowledgeEdge[],
        targetId?: string
      ) => Promise<void>
    )(edges, config.targetAdapterSourceId);
  }

  return {
    nodesIngested: nodes.length,
    edgesIngested: edges.length,
    nodeIds: nodes.map((n) => n.id),
    edgeIds: edges.map((e) => e.id),
  };
}

export async function exportGraphSnapshot(
  graph: AdaptiveKnowledgeGraph
): Promise<KnowledgeGraphSnapshot> {
  const stats = await graph.getStats();
  return {
    schemaVersion: KNOWLEDGE_SNAPSHOT_SCHEMA_VERSION,
    sourceId: graph.sourceId,
    name: graph.name,
    priority: graph.priority,
    exportedAt: new Date().toISOString(),
    nodes: graph.exportNodes(),
    edges: graph.exportEdges(),
    stats,
  };
}

export async function importGraphSnapshot(
  target: KnowledgeSourceAdapter,
  snapshot: KnowledgeGraphSnapshot,
  options: ImportSnapshotOptions = {}
): Promise<ImportSnapshotResult> {
  if (!snapshot || typeof snapshot !== 'object') {
    throw new TypeError('importGraphSnapshot expected a snapshot object.');
  }
  if (!Array.isArray(snapshot.nodes) || !Array.isArray(snapshot.edges)) {
    throw new TypeError('KnowledgeGraphSnapshot must contain nodes and edges arrays.');
  }

  const mode = options.mode ?? 'merge';
  if (mode === 'replace' && target instanceof AdaptiveKnowledgeGraph) {
    target.clear();
  }

  const nodesToImport = options.overrideSourceId
    ? snapshot.nodes.map((node) => ({ ...node, sourceId: options.overrideSourceId! }))
    : snapshot.nodes;

  if (nodesToImport.length > 0) {
    if (typeof target.upsertNodes !== 'function') {
      throw new TypeError(`Target adapter "${target.sourceId}" does not support upsertNodes.`);
    }
    await target.upsertNodes(nodesToImport);
  }

  if (snapshot.edges.length > 0) {
    if (typeof target.upsertEdges !== 'function') {
      throw new TypeError(`Target adapter "${target.sourceId}" does not support upsertEdges.`);
    }
    await target.upsertEdges(snapshot.edges);
  }

  return {
    schemaVersion: snapshot.schemaVersion ?? KNOWLEDGE_SNAPSHOT_SCHEMA_VERSION,
    mode,
    nodesImported: nodesToImport.length,
    edgesImported: snapshot.edges.length,
  };
}

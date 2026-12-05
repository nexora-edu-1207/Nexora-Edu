/**
 * Nexora AEI — Federated Knowledge Layer
 *
 * Aggregates multiple `KnowledgeSourceAdapter` instances by priority,
 * merges & deduplicates `KnowledgeMatch` results, supports runtime adapter
 * registration/unregistration, federated pathfinding/reinforcement, and
 * emits optional `AEIEventBus` events on mutations and reinforcement.
 */

import { AEIEventBus, clampUnit } from '../intelligence-interface/index.ts';
import type {
  KnowledgeEdge,
  KnowledgeGraphStats,
  KnowledgeMatch,
  KnowledgeNeighbor,
  KnowledgeNeighborOptions,
  KnowledgeNode,
  KnowledgeQuery,
  KnowledgeSourceAdapter,
  UnitInterval,
} from '../intelligence-interface/index.ts';
import type {
  FindPathsOptions,
  KnowledgePath,
  ReinforceKnowledgeOptions,
  ReinforcementReport,
} from './graph-store.ts';

export interface KnowledgeLayerOptions {
  readonly sourceId?: string;
  readonly name?: string;
  readonly priority?: number;
  readonly adapters?: readonly KnowledgeSourceAdapter[];
  readonly eventBus?: AEIEventBus;
}

export interface ReinforceableKnowledgeAdapter extends KnowledgeSourceAdapter {
  reinforceKnowledge(
    nodeIds: readonly string[],
    edgeIds: readonly string[],
    delta: number,
    reason: string,
    options?: ReinforceKnowledgeOptions
  ): Promise<ReinforcementReport>;
}

export interface PathfindingKnowledgeAdapter extends KnowledgeSourceAdapter {
  findPaths(
    fromId: string,
    toId: string,
    options?: FindPathsOptions
  ): Promise<readonly KnowledgePath[]>;
}

function isReinforceable(
  adapter: KnowledgeSourceAdapter
): adapter is ReinforceableKnowledgeAdapter {
  return typeof (adapter as Partial<ReinforceableKnowledgeAdapter>).reinforceKnowledge === 'function';
}

function isPathfindingAdapter(
  adapter: KnowledgeSourceAdapter
): adapter is PathfindingKnowledgeAdapter {
  return typeof (adapter as Partial<PathfindingKnowledgeAdapter>).findPaths === 'function';
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export class KnowledgeLayer implements KnowledgeSourceAdapter {
  readonly sourceId: string;
  readonly name: string;
  readonly priority: number;

  private readonly adapters: Map<string, KnowledgeSourceAdapter> = new Map();
  private readonly eventBus?: AEIEventBus;

  constructor(options: KnowledgeLayerOptions = {}) {
    this.sourceId = isNonEmptyString(options.sourceId)
      ? options.sourceId.trim()
      : 'nexora-knowledge-layer';
    this.name = isNonEmptyString(options.name)
      ? options.name.trim()
      : 'Nexora Federated Knowledge Layer';
    this.priority = options.priority ?? 10;
    this.eventBus = options.eventBus;

    if (options.adapters) {
      for (const adapter of options.adapters) {
        this.registerAdapter(adapter);
      }
    }
  }

  registerAdapter(adapter: KnowledgeSourceAdapter): void {
    if (!adapter || !isNonEmptyString(adapter.sourceId)) {
      throw new TypeError('KnowledgeLayer.registerAdapter requires an adapter with a valid sourceId.');
    }
    this.adapters.set(adapter.sourceId, adapter);
    void this.emitEvent('knowledge.adapter_registered', {
      sourceId: adapter.sourceId,
      name: adapter.name,
      priority: adapter.priority,
    });
  }

  unregisterAdapter(sourceId: string): boolean {
    const removed = this.adapters.delete(sourceId);
    if (removed) {
      void this.emitEvent('knowledge.adapter_unregistered', { sourceId });
    }
    return removed;
  }

  getAdapter(sourceId: string): KnowledgeSourceAdapter | undefined {
    return this.adapters.get(sourceId);
  }

  listAdapters(): readonly KnowledgeSourceAdapter[] {
    return Array.from(this.adapters.values()).sort((a, b) => b.priority - a.priority);
  }

  async query(query: KnowledgeQuery): Promise<readonly KnowledgeMatch[]> {
    const orderedAdapters = this.listAdapters();
    if (orderedAdapters.length === 0) {
      return [];
    }

    const perAdapterMatches = await Promise.all(
      orderedAdapters.map(async (adapter) => ({
        adapter,
        matches: await adapter.query(query),
      }))
    );

    const mergedByNodeId = new Map<
      string,
      {
        match: KnowledgeMatch;
        topPriority: number;
        sources: string[];
      }
    >();

    for (const { adapter, matches } of perAdapterMatches) {
      for (const match of matches) {
        const nodeId = match.node.id;
        const existing = mergedByNodeId.get(nodeId);

        if (!existing) {
          mergedByNodeId.set(nodeId, {
            match: {
              ...match,
              scoreBreakdown: {
                ...match.scoreBreakdown,
                adapterPriority: adapter.priority,
              },
              rationale: match.rationale
                ? `[${adapter.sourceId}] ${match.rationale}`
                : `[${adapter.sourceId}]`,
            },
            topPriority: adapter.priority,
            sources: [adapter.sourceId],
          });
          continue;
        }

        const preferIncoming =
          adapter.priority > existing.topPriority ||
          (adapter.priority === existing.topPriority && match.score > existing.match.score);

        const mergedTags = Array.from(
          new Set([...existing.match.matchedTags, ...match.matchedTags])
        );
        const bestScore = clampUnit(Math.max(existing.match.score, match.score));
        const bestConfidence = clampUnit(
          Math.max(existing.match.confidence, match.confidence)
        );
        const primary = preferIncoming ? match : existing.match;
        const secondary = preferIncoming ? existing.match : match;
        const sources = existing.sources.includes(adapter.sourceId)
          ? existing.sources
          : [...existing.sources, adapter.sourceId];

        const mergedRationale = [primary.rationale, secondary.rationale]
          .filter((part): part is string => Boolean(part))
          .join(' | ');

        mergedByNodeId.set(nodeId, {
          match: {
            node: primary.node,
            score: bestScore,
            confidence: bestConfidence,
            scoreBreakdown: {
              ...secondary.scoreBreakdown,
              ...primary.scoreBreakdown,
              adapterPriority: Math.max(existing.topPriority, adapter.priority),
            },
            matchedTags: mergedTags,
            ...(primary.path ?? secondary.path ? { path: primary.path ?? secondary.path } : {}),
            rationale: `${mergedRationale} (federated from ${sources.join(', ')})`,
          },
          topPriority: Math.max(existing.topPriority, adapter.priority),
          sources,
        });
      }
    }

    const sorted = Array.from(mergedByNodeId.values())
      .sort(
        (a, b) =>
          b.match.score - a.match.score ||
          b.topPriority - a.topPriority ||
          b.match.confidence - a.match.confidence
      )
      .map((entry) => entry.match);

    if (query.limit !== undefined && query.limit >= 0) {
      return sorted.slice(0, query.limit);
    }
    return sorted;
  }

  async getNode(nodeId: string): Promise<KnowledgeNode | null> {
    for (const adapter of this.listAdapters()) {
      const node = await adapter.getNode(nodeId);
      if (node !== null) {
        return node;
      }
    }
    return null;
  }

  async getNeighbors(
    nodeId: string,
    options: KnowledgeNeighborOptions = {}
  ): Promise<readonly KnowledgeNeighbor[]> {
    const orderedAdapters = this.listAdapters();
    const seenKeys = new Set<string>();
    const combined: KnowledgeNeighbor[] = [];

    for (const adapter of orderedAdapters) {
      const neighbors = await adapter.getNeighbors(nodeId, {
        relations: options.relations,
        direction: options.direction,
      });
      for (const neighbor of neighbors) {
        const key = `${neighbor.edge.id}::${neighbor.node.id}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          combined.push(neighbor);
        }
      }
    }

    combined.sort(
      (a, b) => b.edge.weight * b.edge.confidence - a.edge.weight * a.edge.confidence
    );

    if (options.limit !== undefined && options.limit >= 0) {
      return combined.slice(0, options.limit);
    }
    return combined;
  }

  async upsertNodes(
    nodes: readonly KnowledgeNode[],
    targetSourceId?: string
  ): Promise<void> {
    const target = this.resolveWritableAdapter('upsertNodes', targetSourceId);
    await target.upsertNodes!(nodes);
    await this.emitEvent('knowledge.nodes_upserted', {
      targetSourceId: target.sourceId,
      count: nodes.length,
      nodeIds: nodes.map((n) => n.id),
    });
  }

  async upsertEdges(
    edges: readonly KnowledgeEdge[],
    targetSourceId?: string
  ): Promise<void> {
    const target = this.resolveWritableAdapter('upsertEdges', targetSourceId);
    await target.upsertEdges!(edges);
    await this.emitEvent('knowledge.edges_upserted', {
      targetSourceId: target.sourceId,
      count: edges.length,
      edgeIds: edges.map((e) => e.id),
    });
  }

  async findPaths(
    fromId: string,
    toId: string,
    options: FindPathsOptions = {}
  ): Promise<readonly KnowledgePath[]> {
    const orderedAdapters = this.listAdapters();
    if (orderedAdapters.length === 0) {
      return [];
    }

    // If a single adapter supports native findPaths, delegate directly for efficiency.
    if (orderedAdapters.length === 1 && isPathfindingAdapter(orderedAdapters[0])) {
      return orderedAdapters[0].findPaths(fromId, toId, options);
    }

    // Cross-adapter federated Dijkstra pathfinding via getNode + getNeighbors
    const maxDepth = options.maxDepth ?? 6;
    const maxPaths = options.maxPaths ?? 3;
    if (maxPaths <= 0 || maxDepth < 0) {
      return [];
    }

    const minConfidence =
      options.minConfidence !== undefined ? clampUnit(options.minConfidence) : 0;
    const blockedNodes = new Set(options.blockedNodeIds ?? []);
    const blockedEdges = new Set(options.blockedEdgeIds ?? []);
    const hopDecay = clampUnit(options.hopDecay ?? 0.85, 0.85);
    const direction = options.direction === 'both' ? 'both' : 'out';

    const startNode = await this.getNode(fromId);
    const endNode = await this.getNode(toId);
    if (
      !startNode ||
      !endNode ||
      blockedNodes.has(startNode.id) ||
      blockedNodes.has(endNode.id) ||
      startNode.confidence < minConfidence ||
      endNode.confidence < minConfidence
    ) {
      return [];
    }

    if (fromId === toId) {
      return [
        {
          nodes: [startNode],
          edges: [],
          totalCost: 0,
          score: clampUnit(startNode.confidence),
          confidence: clampUnit(startNode.confidence),
          hops: 0,
          rationale: `Start and target node are identical (${startNode.title}).`,
        },
      ];
    }

    interface FederatedSearchState {
      readonly currentId: string;
      readonly nodes: readonly KnowledgeNode[];
      readonly edges: readonly KnowledgeEdge[];
      readonly visited: ReadonlySet<string>;
      readonly totalCost: number;
      readonly score: UnitInterval;
      readonly confidence: UnitInterval;
    }

    const queue: FederatedSearchState[] = [
      {
        currentId: fromId,
        nodes: [startNode],
        edges: [],
        visited: new Set([fromId]),
        totalCost: 0,
        score: clampUnit(startNode.confidence),
        confidence: clampUnit(startNode.confidence),
      },
    ];

    const completed: KnowledgePath[] = [];
    const visitCounts = new Map<string, number>();

    while (queue.length > 0 && completed.length < maxPaths) {
      queue.sort((a, b) => a.totalCost - b.totalCost);
      const state = queue.shift()!;

      if (state.currentId === toId && state.edges.length > 0) {
        const edgeLabels = state.edges.map((e) => `${e.fromId}-[${e.relation}]->${e.toId}`);
        completed.push({
          nodes: state.nodes,
          edges: state.edges,
          totalCost: Number(state.totalCost.toFixed(6)),
          score: clampUnit(state.score),
          confidence: clampUnit(state.confidence),
          hops: state.edges.length,
          rationale: `Discovered ${state.edges.length}-hop federated path (${edgeLabels.join(' | ')}) with score ${state.score.toFixed(3)}.`,
        });
        continue;
      }

      if (state.edges.length >= maxDepth) {
        continue;
      }

      const visits = visitCounts.get(state.currentId) ?? 0;
      if (visits >= maxPaths * 2) {
        continue;
      }
      visitCounts.set(state.currentId, visits + 1);

      const neighbors = await this.getNeighbors(state.currentId, {
        relations: options.relations,
        direction,
      });

      for (const { node: nextNode, edge } of neighbors) {
        if (blockedEdges.has(edge.id) || blockedNodes.has(nextNode.id)) continue;
        if (edge.confidence < minConfidence || nextNode.confidence < minConfidence) continue;
        if (state.visited.has(nextNode.id)) continue;

        const stepStrength = Math.max(
          1e-6,
          clampUnit(edge.weight) *
            clampUnit(edge.confidence) *
            clampUnit(nextNode.confidence) *
            hopDecay
        );
        const stepCost = -Math.log(stepStrength);
        const nextVisited = new Set(state.visited);
        nextVisited.add(nextNode.id);

        queue.push({
          currentId: nextNode.id,
          nodes: [...state.nodes, nextNode],
          edges: [...state.edges, edge],
          visited: nextVisited,
          totalCost: state.totalCost + stepCost,
          score: clampUnit(state.score * stepStrength),
          confidence: clampUnit(
            state.confidence * clampUnit(edge.confidence) * clampUnit(nextNode.confidence)
          ),
        });
      }
    }

    completed.sort((a, b) => b.score - a.score || a.hops - b.hops);
    return completed;
  }

  async reinforceKnowledge(
    nodeIds: readonly string[],
    edgeIds: readonly string[],
    delta: number,
    reason: string,
    options: ReinforceKnowledgeOptions = {}
  ): Promise<readonly ReinforcementReport[]> {
    const reports: ReinforcementReport[] = [];

    for (const adapter of this.listAdapters()) {
      if (isReinforceable(adapter)) {
        const report = await adapter.reinforceKnowledge(
          nodeIds,
          edgeIds,
          delta,
          reason,
          options
        );
        reports.push(report);
      }
    }

    await this.emitEvent('knowledge.reinforced', {
      delta,
      reason,
      nodeIds,
      edgeIds,
      reports,
    });

    return reports;
  }

  async getStats(): Promise<KnowledgeGraphStats> {
    const orderedAdapters = this.listAdapters();
    if (orderedAdapters.length === 0) {
      return {
        nodeCount: 0,
        edgeCount: 0,
        nodesByKind: {},
        edgesByRelation: {},
        sourceCount: 0,
        averageConfidence: 0,
        lastIndexedAt: new Date(0).toISOString(),
      };
    }

    const statsList = await Promise.all(orderedAdapters.map((adapter) => adapter.getStats()));
    const nodesByKind: Record<string, number> = {};
    const edgesByRelation: Record<string, number> = {};
    let nodeCount = 0;
    let edgeCount = 0;
    let weightedConfidenceSum = 0;
    let latestIndexedAt = '';

    for (const stat of statsList) {
      nodeCount += stat.nodeCount;
      edgeCount += stat.edgeCount;
      weightedConfidenceSum += stat.averageConfidence * stat.nodeCount;

      for (const [kind, count] of Object.entries(stat.nodesByKind)) {
        nodesByKind[kind] = (nodesByKind[kind] ?? 0) + count;
      }
      for (const [relation, count] of Object.entries(stat.edgesByRelation)) {
        edgesByRelation[relation] = (edgesByRelation[relation] ?? 0) + count;
      }
      if (!latestIndexedAt || stat.lastIndexedAt > latestIndexedAt) {
        latestIndexedAt = stat.lastIndexedAt;
      }
    }

    return {
      nodeCount,
      edgeCount,
      nodesByKind,
      edgesByRelation,
      sourceCount: orderedAdapters.length,
      averageConfidence: nodeCount > 0 ? clampUnit(weightedConfidenceSum / nodeCount) : 0,
      lastIndexedAt: latestIndexedAt || new Date().toISOString(),
    };
  }

  private resolveWritableAdapter(
    method: 'upsertNodes' | 'upsertEdges',
    targetSourceId?: string
  ): KnowledgeSourceAdapter {
    if (targetSourceId !== undefined) {
      const explicit = this.adapters.get(targetSourceId);
      if (!explicit) {
        throw new Error(`No knowledge adapter registered with sourceId "${targetSourceId}".`);
      }
      if (typeof explicit[method] !== 'function') {
        throw new TypeError(`Knowledge adapter "${targetSourceId}" does not implement ${method}.`);
      }
      return explicit;
    }

    for (const adapter of this.listAdapters()) {
      if (typeof adapter[method] === 'function') {
        return adapter;
      }
    }

    throw new Error(`No registered knowledge adapter supports ${method}.`);
  }

  private async emitEvent<TPayload>(topic: string, payload: TPayload): Promise<void> {
    if (!this.eventBus) {
      return;
    }
    await this.eventBus.emit(topic, this.sourceId, payload);
  }
}

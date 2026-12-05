/**
 * Nexora AEI — Adaptive Knowledge Graph Store
 *
 * Domain-agnostic, weighted multi-relational Knowledge Graph engine implementing
 * `KnowledgeSourceAdapter` with multi-factor adaptive query scoring, Dijkstra/best-first
 * weighted pathfinding, hard/soft constraint evaluation, and outcome-driven reinforcement.
 */

import { CONSTRAINT_OPERATORS, clampUnit } from '../intelligence-interface/index.ts';
import type {
  ConstraintRule,
  ConstraintSet,
  KnowledgeEdge,
  KnowledgeGraphStats,
  KnowledgeMatch,
  KnowledgeNeighbor,
  KnowledgeNeighborOptions,
  KnowledgeNode,
  KnowledgeQuery,
  KnowledgeSourceAdapter,
  MetadataMap,
  UnitInterval,
  WeightMap,
} from '../intelligence-interface/index.ts';

export type CustomConstraintEvaluator = (
  attributeValue: unknown,
  rule: ConstraintRule,
  node: KnowledgeNode
) => boolean;

export interface KnowledgeScoringWeights {
  readonly lexical: number;
  readonly tags: number;
  readonly weights: number;
  readonly embedding: number;
  readonly traversal: number;
  readonly confidence: number;
}

export interface AdaptiveKnowledgeGraphOptions {
  readonly sourceId?: string;
  readonly name?: string;
  readonly priority?: number;
  readonly scoringWeights?: Partial<KnowledgeScoringWeights>;
  readonly customConstraintEvaluators?: Record<string, CustomConstraintEvaluator>;
  readonly hopDecay?: UnitInterval;
}

export interface FindPathsOptions {
  readonly maxDepth?: number;
  readonly maxPaths?: number;
  readonly relations?: readonly string[];
  readonly minConfidence?: UnitInterval;
  readonly blockedNodeIds?: readonly string[];
  readonly blockedEdgeIds?: readonly string[];
  readonly constraints?: ConstraintSet;
  readonly direction?: 'out' | 'both';
  readonly hopDecay?: UnitInterval;
}

export interface KnowledgePath {
  readonly nodes: readonly KnowledgeNode[];
  readonly edges: readonly KnowledgeEdge[];
  readonly totalCost: number;
  readonly score: UnitInterval;
  readonly confidence: UnitInterval;
  readonly hops: number;
  readonly rationale: string;
}

export interface ReinforceKnowledgeOptions {
  readonly targetWeights?: WeightMap;
  readonly weightLearningRate?: number;
  readonly edgeWeightMultiplier?: number;
}

export interface ReinforcementReport {
  readonly sourceId: string;
  readonly delta: number;
  readonly reason: string;
  readonly updatedNodeIds: readonly string[];
  readonly updatedEdgeIds: readonly string[];
  readonly missingNodeIds: readonly string[];
  readonly missingEdgeIds: readonly string[];
  readonly timestamp: string;
}

interface ConstraintEvaluation {
  readonly passedHard: boolean;
  readonly failedHardRules: readonly string[];
  readonly failedSoftRules: readonly string[];
  readonly softPenalty: UnitInterval;
}

interface TraversalVisit {
  readonly score: UnitInterval;
  readonly path: readonly KnowledgeEdge[];
  readonly hops: number;
}

const DEFAULT_SCORING_WEIGHTS: KnowledgeScoringWeights = {
  lexical: 0.25,
  tags: 0.2,
  weights: 0.25,
  embedding: 0.2,
  traversal: 0.25,
  confidence: 0.1,
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9\u00c0-\u024f]+/i)
    .filter((token) => token.length > 0);
}

function collectStringValues(value: unknown, out: string[], depth = 0): void {
  if (depth > 3 || value === null || value === undefined) {
    return;
  }
  if (typeof value === 'string') {
    if (value.trim().length > 0) {
      out.push(value);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectStringValues(item, out, depth + 1);
    }
    return;
  }
  if (typeof value === 'object') {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      collectStringValues(entry, out, depth + 1);
    }
  }
}

function computeTokenSimilarity(queryTokens: readonly string[], targetText: string): number {
  if (queryTokens.length === 0 || targetText.trim().length === 0) {
    return 0;
  }
  const targetTokens = tokenize(targetText);
  if (targetTokens.length === 0) {
    return 0;
  }
  const targetSet = new Set(targetTokens);
  const querySet = new Set(queryTokens);

  let matchedQueryTokens = 0;
  for (const token of querySet) {
    if (targetSet.has(token)) {
      matchedQueryTokens += 1;
      continue;
    }
    // Partial prefix/substring match for compound concepts
    for (const candidate of targetSet) {
      if (
        (candidate.length >= 4 && candidate.includes(token) && token.length >= 3) ||
        (token.length >= 4 && token.includes(candidate) && candidate.length >= 3)
      ) {
        matchedQueryTokens += 0.6;
        break;
      }
    }
  }

  const recall = matchedQueryTokens / querySet.size;
  const unionSize = new Set([...querySet, ...targetSet]).size;
  const jaccard = unionSize > 0 ? matchedQueryTokens / unionSize : 0;
  return clampUnit(recall * 0.75 + jaccard * 0.25);
}

function computeLexicalScore(queryText: string, node: KnowledgeNode): number {
  const queryTokens = tokenize(queryText);
  if (queryTokens.length === 0) {
    return 0;
  }

  const titleScore = computeTokenSimilarity(queryTokens, node.title);
  const summaryScore = node.summary ? computeTokenSimilarity(queryTokens, node.summary) : 0;
  const tagsScore = computeTokenSimilarity(queryTokens, node.tags.join(' '));

  const attrStrings: string[] = [];
  collectStringValues(node.attributes, attrStrings);
  const attrScore =
    attrStrings.length > 0 ? computeTokenSimilarity(queryTokens, attrStrings.join(' ')) : 0;

  const normalizedQuery = queryText.trim().toLowerCase();
  const exactPhraseBonus =
    node.title.toLowerCase().includes(normalizedQuery) ||
    (node.summary?.toLowerCase().includes(normalizedQuery) ?? false)
      ? 0.15
      : 0;

  const weighted =
    titleScore * 0.45 + tagsScore * 0.25 + summaryScore * 0.2 + attrScore * 0.1 + exactPhraseBonus;
  return clampUnit(weighted);
}

function computeWeightMapCosine(target: WeightMap, candidate: WeightMap): number {
  const targetEntries = Object.entries(target);
  if (targetEntries.length === 0) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  for (const [key, value] of targetEntries) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      continue;
    }
    normA += value * value;
    const candValue = candidate[key];
    if (typeof candValue === 'number' && Number.isFinite(candValue)) {
      dot += value * candValue;
    }
  }

  let normB = 0;
  for (const candValue of Object.values(candidate)) {
    if (typeof candValue === 'number' && Number.isFinite(candValue)) {
      normB += candValue * candValue;
    }
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  const cosine = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return clampUnit(Math.max(0, cosine));
}

function computeEmbeddingCosine(
  queryEmbedding: readonly number[],
  nodeEmbedding: readonly number[] | undefined
): number {
  if (!nodeEmbedding || queryEmbedding.length === 0 || queryEmbedding.length !== nodeEmbedding.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < queryEmbedding.length; i += 1) {
    const a = queryEmbedding[i];
    const b = nodeEmbedding[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      return 0;
    }
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  const cosine = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return clampUnit(Math.max(0, cosine));
}

function resolveAttributePath(node: KnowledgeNode, key: string): unknown {
  const segments = key.split('.');
  let current: unknown = node.attributes;
  for (const segment of segments) {
    if (current !== null && typeof current === 'object' && !Array.isArray(current)) {
      current = (current as Record<string, unknown>)[segment];
    } else {
      current = undefined;
      break;
    }
  }

  if (current !== undefined) {
    return current;
  }

  // Fallback to top-level KnowledgeNode fields when attribute key matches
  if (key === 'kind') return node.kind;
  if (key === 'title') return node.title;
  if (key === 'confidence') return node.confidence;
  if (key === 'sourceId') return node.sourceId;
  if (key === 'tags') return node.tags;
  return undefined;
}

export class AdaptiveKnowledgeGraph implements KnowledgeSourceAdapter {
  readonly sourceId: string;
  readonly name: string;
  readonly priority: number;

  private readonly nodes: Map<string, KnowledgeNode> = new Map();
  private readonly edges: Map<string, KnowledgeEdge> = new Map();
  private readonly outEdges: Map<string, Set<string>> = new Map();
  private readonly inEdges: Map<string, Set<string>> = new Map();
  private readonly customEvaluators: Map<string, CustomConstraintEvaluator> = new Map();
  private readonly scoringWeights: KnowledgeScoringWeights;
  private readonly hopDecay: UnitInterval;
  private lastIndexedAt: string;

  constructor(options: AdaptiveKnowledgeGraphOptions = {}) {
    this.sourceId = isNonEmptyString(options.sourceId)
      ? options.sourceId.trim()
      : 'adaptive-knowledge-graph';
    this.name = isNonEmptyString(options.name)
      ? options.name.trim()
      : 'Adaptive Knowledge Graph';
    this.priority = options.priority ?? 1;
    this.hopDecay = clampUnit(options.hopDecay ?? 0.85, 0.85);
    this.scoringWeights = {
      lexical: options.scoringWeights?.lexical ?? DEFAULT_SCORING_WEIGHTS.lexical,
      tags: options.scoringWeights?.tags ?? DEFAULT_SCORING_WEIGHTS.tags,
      weights: options.scoringWeights?.weights ?? DEFAULT_SCORING_WEIGHTS.weights,
      embedding: options.scoringWeights?.embedding ?? DEFAULT_SCORING_WEIGHTS.embedding,
      traversal: options.scoringWeights?.traversal ?? DEFAULT_SCORING_WEIGHTS.traversal,
      confidence: options.scoringWeights?.confidence ?? DEFAULT_SCORING_WEIGHTS.confidence,
    };

    if (options.customConstraintEvaluators) {
      for (const [key, fn] of Object.entries(options.customConstraintEvaluators)) {
        this.customEvaluators.set(key, fn);
      }
    }

    this.lastIndexedAt = new Date().toISOString();
  }

  registerConstraintEvaluator(keyOrRuleId: string, evaluator: CustomConstraintEvaluator): void {
    if (!isNonEmptyString(keyOrRuleId)) {
      throw new TypeError('Constraint evaluator key must be a non-empty string.');
    }
    this.customEvaluators.set(keyOrRuleId.trim(), evaluator);
  }

  async upsertNodes(nodes: readonly KnowledgeNode[]): Promise<void> {
    if (!Array.isArray(nodes)) {
      throw new TypeError('upsertNodes expected an array of KnowledgeNode items.');
    }

    const now = new Date().toISOString();
    for (const node of nodes) {
      if (!isNonEmptyString(node.id)) {
        throw new TypeError('KnowledgeNode.id must be a non-empty string.');
      }
      if (!isNonEmptyString(node.kind)) {
        throw new TypeError(`KnowledgeNode "${node.id}" must have a non-empty kind.`);
      }
      if (!isNonEmptyString(node.title)) {
        throw new TypeError(`KnowledgeNode "${node.id}" must have a non-empty title.`);
      }

      const normalized: KnowledgeNode = {
        ...node,
        id: node.id.trim(),
        kind: node.kind.trim(),
        title: node.title.trim(),
        tags: [...node.tags],
        weights: { ...node.weights },
        ...(node.embedding ? { embedding: [...node.embedding] } : {}),
        confidence: clampUnit(node.confidence),
        sourceId: isNonEmptyString(node.sourceId) ? node.sourceId.trim() : this.sourceId,
        attributes: { ...node.attributes },
        updatedAt: isNonEmptyString(node.updatedAt) ? node.updatedAt : now,
      };
      this.nodes.set(normalized.id, normalized);
    }

    this.lastIndexedAt = now;
  }

  async upsertEdges(edges: readonly KnowledgeEdge[]): Promise<void> {
    if (!Array.isArray(edges)) {
      throw new TypeError('upsertEdges expected an array of KnowledgeEdge items.');
    }

    for (const edge of edges) {
      if (!isNonEmptyString(edge.id)) {
        throw new TypeError('KnowledgeEdge.id must be a non-empty string.');
      }
      if (!isNonEmptyString(edge.fromId) || !isNonEmptyString(edge.toId)) {
        throw new TypeError(`KnowledgeEdge "${edge.id}" must have non-empty fromId and toId.`);
      }
      if (!isNonEmptyString(edge.relation)) {
        throw new TypeError(`KnowledgeEdge "${edge.id}" must have a non-empty relation.`);
      }

      const id = edge.id.trim();
      const existing = this.edges.get(id);
      if (existing) {
        this.outEdges.get(existing.fromId)?.delete(id);
        this.inEdges.get(existing.toId)?.delete(id);
      }

      const normalized: KnowledgeEdge = {
        ...edge,
        id,
        fromId: edge.fromId.trim(),
        toId: edge.toId.trim(),
        relation: edge.relation.trim(),
        weight: clampUnit(edge.weight),
        confidence: clampUnit(edge.confidence),
        ...(edge.attributes ? { attributes: { ...edge.attributes } } : {}),
      };

      this.edges.set(id, normalized);
      this.addAdjacency(this.outEdges, normalized.fromId, id);
      this.addAdjacency(this.inEdges, normalized.toId, id);
    }

    this.lastIndexedAt = new Date().toISOString();
  }

  async removeNode(nodeId: string): Promise<boolean> {
    if (!this.nodes.has(nodeId)) {
      return false;
    }

    const incidentIds = new Set<string>([
      ...(this.outEdges.get(nodeId) ?? []),
      ...(this.inEdges.get(nodeId) ?? []),
    ]);

    for (const edgeId of incidentIds) {
      await this.removeEdge(edgeId);
    }

    this.outEdges.delete(nodeId);
    this.inEdges.delete(nodeId);
    this.nodes.delete(nodeId);
    this.lastIndexedAt = new Date().toISOString();
    return true;
  }

  async removeEdge(edgeId: string): Promise<boolean> {
    const existing = this.edges.get(edgeId);
    if (!existing) {
      return false;
    }

    this.outEdges.get(existing.fromId)?.delete(edgeId);
    this.inEdges.get(existing.toId)?.delete(edgeId);
    this.edges.delete(edgeId);
    this.lastIndexedAt = new Date().toISOString();
    return true;
  }

  clear(): void {
    this.nodes.clear();
    this.edges.clear();
    this.outEdges.clear();
    this.inEdges.clear();
    this.lastIndexedAt = new Date().toISOString();
  }

  exportNodes(): readonly KnowledgeNode[] {
    return Array.from(this.nodes.values());
  }

  exportEdges(): readonly KnowledgeEdge[] {
    return Array.from(this.edges.values());
  }

  async getNode(nodeId: string): Promise<KnowledgeNode | null> {
    return this.nodes.get(nodeId) ?? null;
  }

  async getNeighbors(
    nodeId: string,
    options: KnowledgeNeighborOptions = {}
  ): Promise<readonly KnowledgeNeighbor[]> {
    const direction = options.direction ?? 'both';
    const relationFilter =
      options.relations && options.relations.length > 0 ? new Set(options.relations) : undefined;

    const results: KnowledgeNeighbor[] = [];
    const seenEdgeIds = new Set<string>();

    const considerEdge = (edge: KnowledgeEdge, neighborId: string): void => {
      if (seenEdgeIds.has(edge.id)) {
        return;
      }
      if (relationFilter && !relationFilter.has(edge.relation)) {
        return;
      }
      const neighborNode = this.nodes.get(neighborId);
      if (!neighborNode) {
        return;
      }
      seenEdgeIds.add(edge.id);
      results.push({ node: neighborNode, edge });
    };

    if (direction === 'out' || direction === 'both') {
      for (const edgeId of this.outEdges.get(nodeId) ?? []) {
        const edge = this.edges.get(edgeId);
        if (edge) considerEdge(edge, edge.toId);
      }
      for (const edgeId of this.inEdges.get(nodeId) ?? []) {
        const edge = this.edges.get(edgeId);
        if (edge?.bidirectional) considerEdge(edge, edge.fromId);
      }
    }

    if (direction === 'in' || direction === 'both') {
      for (const edgeId of this.inEdges.get(nodeId) ?? []) {
        const edge = this.edges.get(edgeId);
        if (edge) considerEdge(edge, edge.fromId);
      }
      for (const edgeId of this.outEdges.get(nodeId) ?? []) {
        const edge = this.edges.get(edgeId);
        if (edge?.bidirectional) considerEdge(edge, edge.toId);
      }
    }

    results.sort(
      (a, b) => b.edge.weight * b.edge.confidence - a.edge.weight * a.edge.confidence
    );

    if (options.limit !== undefined && options.limit >= 0) {
      return results.slice(0, options.limit);
    }
    return results;
  }

  async getStats(): Promise<KnowledgeGraphStats> {
    const nodesByKind: Record<string, number> = {};
    const distinctSources = new Set<string>();
    let confidenceSum = 0;

    for (const node of this.nodes.values()) {
      nodesByKind[node.kind] = (nodesByKind[node.kind] ?? 0) + 1;
      distinctSources.add(node.sourceId);
      confidenceSum += node.confidence;
    }

    const edgesByRelation: Record<string, number> = {};
    for (const edge of this.edges.values()) {
      edgesByRelation[edge.relation] = (edgesByRelation[edge.relation] ?? 0) + 1;
    }

    return {
      nodeCount: this.nodes.size,
      edgeCount: this.edges.size,
      nodesByKind,
      edgesByRelation,
      sourceCount: distinctSources.size,
      averageConfidence: this.nodes.size > 0 ? clampUnit(confidenceSum / this.nodes.size) : 0,
      lastIndexedAt: this.lastIndexedAt,
    };
  }

  async query(query: KnowledgeQuery): Promise<readonly KnowledgeMatch[]> {
    const kindsSet = query.kinds && query.kinds.length > 0 ? new Set(query.kinds) : undefined;
    const requiredTags = (query.requiredTags ?? []).map((t) => t.toLowerCase());
    const preferredTags = (query.preferredTags ?? []).map((t) => t.toLowerCase());
    const minConfidence =
      query.minConfidence !== undefined ? clampUnit(query.minConfidence) : 0;

    const hasText = isNonEmptyString(query.text);
    const hasPreferredTags = preferredTags.length > 0;
    const hasTargetWeights =
      query.targetWeights !== undefined && Object.keys(query.targetWeights).length > 0;
    const hasEmbedding = query.embedding !== undefined && query.embedding.length > 0;
    const hasSeeds = query.seedNodeIds !== undefined && query.seedNodeIds.length > 0;

    const traversalVisits = hasSeeds
      ? this.computeTraversalScores(
          query.seedNodeIds!,
          query.maxHops ?? 2,
          query.relations,
          minConfidence
        )
      : new Map<string, TraversalVisit>();

    const anyRelevanceSignal =
      hasText || hasPreferredTags || hasTargetWeights || hasEmbedding || hasSeeds;

    const matches: KnowledgeMatch[] = [];

    for (const node of this.nodes.values()) {
      if (kindsSet && !kindsSet.has(node.kind)) {
        continue;
      }
      if (node.confidence < minConfidence) {
        continue;
      }

      const lowerNodeTags = new Set(node.tags.map((t) => t.toLowerCase()));
      if (requiredTags.length > 0 && !requiredTags.every((tag) => lowerNodeTags.has(tag))) {
        continue;
      }

      const constraintEval = this.evaluateConstraints(node, query.constraints);
      if (!constraintEval.passedHard) {
        continue;
      }

      const matchedTags: string[] = [];
      for (const tag of node.tags) {
        const lower = tag.toLowerCase();
        if (requiredTags.includes(lower) || preferredTags.includes(lower)) {
          matchedTags.push(tag);
        }
      }

      const breakdown: WeightMap = {};
      const rationaleParts: string[] = [];
      let weightedSum = 0;
      let activeWeightSum = 0;

      if (hasText) {
        const lexicalScore = computeLexicalScore(query.text!, node);
        breakdown.lexical = lexicalScore;
        weightedSum += lexicalScore * this.scoringWeights.lexical;
        activeWeightSum += this.scoringWeights.lexical;
        if (lexicalScore > 0) {
          rationaleParts.push(`lexical=${lexicalScore.toFixed(3)}`);
        }
      }

      if (hasPreferredTags) {
        let preferredMatches = 0;
        for (const tag of preferredTags) {
          if (lowerNodeTags.has(tag)) {
            preferredMatches += 1;
          }
        }
        const tagScore = clampUnit(preferredMatches / preferredTags.length);
        breakdown.tags = tagScore;
        weightedSum += tagScore * this.scoringWeights.tags;
        activeWeightSum += this.scoringWeights.tags;
        if (tagScore > 0) {
          rationaleParts.push(`tags=${preferredMatches}/${preferredTags.length}`);
        }
      }

      if (hasTargetWeights) {
        const weightScore = computeWeightMapCosine(query.targetWeights!, node.weights);
        breakdown.weights = weightScore;
        weightedSum += weightScore * this.scoringWeights.weights;
        activeWeightSum += this.scoringWeights.weights;
        if (weightScore > 0) {
          rationaleParts.push(`weights=${weightScore.toFixed(3)}`);
        }
      }

      if (hasEmbedding) {
        const embeddingScore = computeEmbeddingCosine(query.embedding!, node.embedding);
        breakdown.embedding = embeddingScore;
        weightedSum += embeddingScore * this.scoringWeights.embedding;
        activeWeightSum += this.scoringWeights.embedding;
        if (embeddingScore > 0) {
          rationaleParts.push(`embedding=${embeddingScore.toFixed(3)}`);
        }
      }

      let path: readonly KnowledgeEdge[] | undefined;
      if (hasSeeds) {
        const visit = traversalVisits.get(node.id);
        const traversalScore = visit ? visit.score : 0;
        if (visit && visit.path.length > 0) {
          path = visit.path;
        }
        breakdown.traversal = traversalScore;
        weightedSum += traversalScore * this.scoringWeights.traversal;
        activeWeightSum += this.scoringWeights.traversal;
        if (traversalScore > 0) {
          rationaleParts.push(
            `traversal=${traversalScore.toFixed(3)}(hops=${visit?.hops ?? 0})`
          );
        }
      }

      let baseScore: number;
      if (!anyRelevanceSignal) {
        baseScore = node.confidence;
        breakdown.confidence = node.confidence;
        rationaleParts.push(`confidence=${node.confidence.toFixed(3)}`);
      } else {
        const relevance = activeWeightSum > 0 ? weightedSum / activeWeightSum : 0;
        // Skip completely unrelated nodes when relevance signals are active
        if (relevance <= 0) {
          continue;
        }
        const confWeight = this.scoringWeights.confidence;
        baseScore = clampUnit(
          (relevance * (1 - confWeight)) + node.confidence * confWeight
        );
        breakdown.relevance = relevance;
        breakdown.confidence = node.confidence;
        rationaleParts.push(`confidence=${node.confidence.toFixed(3)}`);
      }

      const penaltyMultiplier = clampUnit(1 - constraintEval.softPenalty);
      const finalScore = clampUnit(baseScore * penaltyMultiplier);
      if (constraintEval.softPenalty > 0) {
        breakdown.softConstraintPenalty = constraintEval.softPenalty;
        rationaleParts.push(
          `softPenalty=-${constraintEval.softPenalty.toFixed(3)}[${constraintEval.failedSoftRules.join(',')}]`
        );
      }

      matches.push({
        node,
        score: finalScore,
        confidence: node.confidence,
        scoreBreakdown: breakdown,
        matchedTags,
        ...(path ? { path } : {}),
        rationale: rationaleParts.join('; '),
      });
    }

    matches.sort((a, b) => b.score - a.score || b.confidence - a.confidence);

    if (query.limit !== undefined && query.limit >= 0) {
      return matches.slice(0, query.limit);
    }
    return matches;
  }

  /**
   * Weighted Dijkstra / best-first simple pathfinding across KnowledgeEdges.
   * Discovers multi-step prerequisite or bridge routes without hardcoded pathways.
   */
  async findPaths(
    fromId: string,
    toId: string,
    options: FindPathsOptions = {}
  ): Promise<readonly KnowledgePath[]> {
    const maxDepth = options.maxDepth ?? 6;
    const maxPaths = options.maxPaths ?? 3;
    if (maxPaths <= 0 || maxDepth < 0) {
      return [];
    }

    const minConfidence =
      options.minConfidence !== undefined ? clampUnit(options.minConfidence) : 0;
    const blockedNodes = new Set(options.blockedNodeIds ?? []);
    const blockedEdges = new Set(options.blockedEdgeIds ?? []);
    const relationFilter =
      options.relations && options.relations.length > 0 ? new Set(options.relations) : undefined;
    const direction = options.direction ?? 'out';
    const hopDecay = clampUnit(options.hopDecay ?? this.hopDecay, this.hopDecay);

    const isNodeAllowed = (node: KnowledgeNode | undefined): node is KnowledgeNode => {
      if (!node) return false;
      if (blockedNodes.has(node.id)) return false;
      if (node.confidence < minConfidence) return false;
      if (options.constraints && !this.evaluateConstraints(node, options.constraints).passedHard) {
        return false;
      }
      return true;
    };

    const startNode = this.nodes.get(fromId);
    const endNode = this.nodes.get(toId);
    if (!isNodeAllowed(startNode) || !isNodeAllowed(endNode)) {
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

    interface SearchState {
      readonly currentId: string;
      readonly nodes: readonly KnowledgeNode[];
      readonly edges: readonly KnowledgeEdge[];
      readonly visited: ReadonlySet<string>;
      readonly totalCost: number;
      readonly score: UnitInterval;
      readonly confidence: UnitInterval;
    }

    const queue: SearchState[] = [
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
    // Track best cost seen per (nodeId) up to maxPaths visits so we still find alternative routes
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
          rationale: `Discovered ${state.edges.length}-hop path (${edgeLabels.join(' | ')}) with score ${state.score.toFixed(3)}.`,
        });
        continue;
      }

      if (state.edges.length >= maxDepth) {
        continue;
      }

      const visitsForNode = visitCounts.get(state.currentId) ?? 0;
      if (visitsForNode >= maxPaths * 2) {
        continue;
      }
      visitCounts.set(state.currentId, visitsForNode + 1);

      const candidateEdges = this.collectTraversableEdges(state.currentId, direction);
      for (const { edge, nextId } of candidateEdges) {
        if (blockedEdges.has(edge.id)) continue;
        if (edge.confidence < minConfidence) continue;
        if (relationFilter && !relationFilter.has(edge.relation)) continue;
        if (state.visited.has(nextId)) continue;

        const nextNode = this.nodes.get(nextId);
        if (!isNodeAllowed(nextNode)) continue;

        const stepStrength = Math.max(
          1e-6,
          clampUnit(edge.weight) *
            clampUnit(edge.confidence) *
            clampUnit(nextNode.confidence) *
            hopDecay
        );
        const stepCost = -Math.log(stepStrength);
        const nextVisited = new Set(state.visited);
        nextVisited.add(nextId);

        queue.push({
          currentId: nextId,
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

  /**
   * Adapts node and edge confidence (and optionally node weights) when learner outcomes
   * validate (positive delta) or refute (negative delta) knowledge entries.
   */
  async reinforceKnowledge(
    nodeIds: readonly string[],
    edgeIds: readonly string[],
    delta: number,
    reason: string,
    options: ReinforceKnowledgeOptions = {}
  ): Promise<ReinforcementReport> {
    if (typeof delta !== 'number' || !Number.isFinite(delta)) {
      throw new RangeError(`reinforceKnowledge expected a finite delta, received: ${String(delta)}.`);
    }
    if (!isNonEmptyString(reason)) {
      throw new TypeError('reinforceKnowledge requires a non-empty reason.');
    }

    const now = new Date().toISOString();
    const updatedNodeIds: string[] = [];
    const missingNodeIds: string[] = [];
    const updatedEdgeIds: string[] = [];
    const missingEdgeIds: string[] = [];

    const weightLearningRate = clampUnit(
      options.weightLearningRate ?? Math.min(0.5, Math.abs(delta)),
      0.1
    );
    const edgeWeightMult = options.edgeWeightMultiplier ?? 0.75;

    for (const nodeId of nodeIds) {
      const node = this.nodes.get(nodeId);
      if (!node) {
        missingNodeIds.push(nodeId);
        continue;
      }

      const nextWeights: WeightMap = { ...node.weights };
      if (options.targetWeights) {
        const directionSign = delta >= 0 ? 1 : -1;
        for (const [key, targetVal] of Object.entries(options.targetWeights)) {
          if (typeof targetVal !== 'number' || !Number.isFinite(targetVal)) {
            continue;
          }
          const currentVal = nextWeights[key] ?? 0;
          const updatedVal =
            directionSign > 0
              ? currentVal + weightLearningRate * (targetVal - currentVal)
              : currentVal - weightLearningRate * Math.abs(targetVal) * 0.5;
          nextWeights[key] = clampUnit(updatedVal);
        }
      }

      const updatedNode: KnowledgeNode = {
        ...node,
        confidence: clampUnit(node.confidence + delta),
        weights: nextWeights,
        updatedAt: now,
      };
      this.nodes.set(nodeId, updatedNode);
      updatedNodeIds.push(nodeId);
    }

    for (const edgeId of edgeIds) {
      const edge = this.edges.get(edgeId);
      if (!edge) {
        missingEdgeIds.push(edgeId);
        continue;
      }

      const updatedEdge: KnowledgeEdge = {
        ...edge,
        confidence: clampUnit(edge.confidence + delta),
        weight: clampUnit(edge.weight + delta * edgeWeightMult),
      };
      this.edges.set(edgeId, updatedEdge);
      updatedEdgeIds.push(edgeId);
    }

    this.lastIndexedAt = now;

    return {
      sourceId: this.sourceId,
      delta,
      reason: reason.trim(),
      updatedNodeIds,
      updatedEdgeIds,
      missingNodeIds,
      missingEdgeIds,
      timestamp: now,
    };
  }

  private computeTraversalScores(
    seedNodeIds: readonly string[],
    maxHops: number,
    relations: readonly string[] | undefined,
    minConfidence: UnitInterval
  ): Map<string, TraversalVisit> {
    const visits = new Map<string, TraversalVisit>();
    const relationFilter =
      relations && relations.length > 0 ? new Set(relations) : undefined;

    interface QueueNode {
      readonly nodeId: string;
      readonly hops: number;
      readonly score: UnitInterval;
      readonly path: readonly KnowledgeEdge[];
    }

    const queue: QueueNode[] = [];

    for (const seedId of seedNodeIds) {
      const seedNode = this.nodes.get(seedId);
      if (!seedNode || seedNode.confidence < minConfidence) {
        continue;
      }
      const initialVisit: TraversalVisit = { score: 1, path: [], hops: 0 };
      visits.set(seedId, initialVisit);
      queue.push({ nodeId: seedId, hops: 0, score: 1, path: [] });
    }

    while (queue.length > 0) {
      queue.sort((a, b) => b.score - a.score);
      const current = queue.shift()!;
      if (current.hops >= maxHops) {
        continue;
      }

      const neighbors = this.collectTraversableEdges(current.nodeId, 'out');
      for (const { edge, nextId } of neighbors) {
        if (edge.confidence < minConfidence) continue;
        if (relationFilter && !relationFilter.has(edge.relation)) continue;
        if (current.path.some((e) => e.id === edge.id)) continue;

        const nextNode = this.nodes.get(nextId);
        if (!nextNode || nextNode.confidence < minConfidence) continue;

        const nextScore = clampUnit(
          current.score *
            clampUnit(edge.weight) *
            clampUnit(edge.confidence) *
            this.hopDecay
        );
        if (nextScore <= 0) continue;

        const existing = visits.get(nextId);
        if (!existing || nextScore > existing.score) {
          const nextPath = [...current.path, edge];
          visits.set(nextId, {
            score: nextScore,
            path: nextPath,
            hops: current.hops + 1,
          });
          queue.push({
            nodeId: nextId,
            hops: current.hops + 1,
            score: nextScore,
            path: nextPath,
          });
        }
      }
    }

    return visits;
  }

  private evaluateConstraints(
    node: KnowledgeNode,
    constraints: ConstraintSet | undefined
  ): ConstraintEvaluation {
    if (!constraints || constraints.rules.length === 0) {
      return {
        passedHard: true,
        failedHardRules: [],
        failedSoftRules: [],
        softPenalty: 0,
      };
    }

    const failedHardRules: string[] = [];
    const failedSoftRules: string[] = [];
    let softPenaltySum = 0;

    for (const rule of constraints.rules) {
      const passed = this.evaluateSingleRule(node, rule);
      if (passed) {
        continue;
      }
      if (rule.severity === 'hard') {
        failedHardRules.push(rule.id);
      } else {
        failedSoftRules.push(rule.id);
        softPenaltySum += clampUnit(rule.weight ?? 0.25, 0.25);
      }
    }

    return {
      passedHard: failedHardRules.length === 0,
      failedHardRules,
      failedSoftRules,
      softPenalty: clampUnit(softPenaltySum),
    };
  }

  private evaluateSingleRule(node: KnowledgeNode, rule: ConstraintRule): boolean {
    const attrValue = resolveAttributePath(node, rule.key);

    switch (rule.operator) {
      case CONSTRAINT_OPERATORS.EQ:
        return attrValue === rule.value;
      case CONSTRAINT_OPERATORS.NEQ:
        return attrValue !== rule.value;
      case CONSTRAINT_OPERATORS.LT:
        return (
          typeof attrValue === 'number' &&
          typeof rule.value === 'number' &&
          attrValue < rule.value
        );
      case CONSTRAINT_OPERATORS.LTE:
        return (
          typeof attrValue === 'number' &&
          typeof rule.value === 'number' &&
          attrValue <= rule.value
        );
      case CONSTRAINT_OPERATORS.GT:
        return (
          typeof attrValue === 'number' &&
          typeof rule.value === 'number' &&
          attrValue > rule.value
        );
      case CONSTRAINT_OPERATORS.GTE:
        return (
          typeof attrValue === 'number' &&
          typeof rule.value === 'number' &&
          attrValue >= rule.value
        );
      case CONSTRAINT_OPERATORS.IN:
        if (!Array.isArray(rule.value)) return false;
        if (Array.isArray(attrValue)) {
          return attrValue.some((item) => (rule.value as unknown[]).includes(item));
        }
        return rule.value.includes(attrValue);
      case CONSTRAINT_OPERATORS.NOT_IN:
        if (!Array.isArray(rule.value)) return false;
        if (Array.isArray(attrValue)) {
          return attrValue.every((item) => !(rule.value as unknown[]).includes(item));
        }
        return !rule.value.includes(attrValue);
      case CONSTRAINT_OPERATORS.CONTAINS:
        if (Array.isArray(attrValue)) {
          return attrValue.includes(rule.value);
        }
        if (typeof attrValue === 'string' && typeof rule.value === 'string') {
          return attrValue.toLowerCase().includes(rule.value.toLowerCase());
        }
        return false;
      case CONSTRAINT_OPERATORS.CUSTOM: {
        const evaluator =
          this.customEvaluators.get(rule.id) ?? this.customEvaluators.get(rule.key);
        if (evaluator) {
          return Boolean(evaluator(attrValue, rule, node));
        }
        if (typeof rule.value === 'function') {
          return Boolean(
            (rule.value as (v: unknown, r: ConstraintRule, n: KnowledgeNode) => boolean)(
              attrValue,
              rule,
              node
            )
          );
        }
        return false;
      }
      default:
        return false;
    }
  }

  private collectTraversableEdges(
    nodeId: string,
    direction: 'out' | 'both'
  ): Array<{ readonly edge: KnowledgeEdge; readonly nextId: string }> {
    const collected: Array<{ readonly edge: KnowledgeEdge; readonly nextId: string }> = [];
    const seen = new Set<string>();

    for (const edgeId of this.outEdges.get(nodeId) ?? []) {
      const edge = this.edges.get(edgeId);
      if (edge && !seen.has(edge.id)) {
        seen.add(edge.id);
        collected.push({ edge, nextId: edge.toId });
      }
    }

    for (const edgeId of this.inEdges.get(nodeId) ?? []) {
      const edge = this.edges.get(edgeId);
      if (edge && !seen.has(edge.id) && (edge.bidirectional || direction === 'both')) {
        seen.add(edge.id);
        collected.push({ edge, nextId: edge.fromId });
      }
    }

    return collected;
  }

  private addAdjacency(index: Map<string, Set<string>>, nodeId: string, edgeId: string): void {
    let set = index.get(nodeId);
    if (!set) {
      set = new Set();
      index.set(nodeId, set);
    }
    set.add(edgeId);
  }
}

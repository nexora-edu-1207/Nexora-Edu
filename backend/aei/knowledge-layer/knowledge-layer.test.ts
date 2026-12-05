/**
 * Nexora AEI — Knowledge Layer Test Suite
 *
 * Covers AdaptiveKnowledgeGraph, KnowledgeLayer federation, snapshot-loader,
 * multi-factor query scoring, weighted pathfinding, constraint evaluation,
 * and runtime outcome-driven reinforcement.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AEIEventBus, CONSTRAINT_OPERATORS } from '../intelligence-interface/index.ts';
import type {
  AEIMessageEnvelope,
  ConstraintSet,
  KnowledgeEdge,
  KnowledgeNode,
} from '../intelligence-interface/index.ts';
import {
  AdaptiveKnowledgeGraph,
  exportGraphSnapshot,
  importGraphSnapshot,
  ingestRecords,
  KnowledgeLayer,
} from './index.ts';

function makeNode(overrides: Partial<KnowledgeNode> & Pick<KnowledgeNode, 'id' | 'title'>): KnowledgeNode {
  return {
    id: overrides.id,
    kind: overrides.kind ?? 'concept',
    title: overrides.title,
    ...(overrides.summary !== undefined ? { summary: overrides.summary } : {}),
    tags: overrides.tags ?? [],
    weights: overrides.weights ?? {},
    ...(overrides.embedding !== undefined ? { embedding: overrides.embedding } : {}),
    confidence: overrides.confidence ?? 0.85,
    sourceId: overrides.sourceId ?? 'test-source',
    attributes: overrides.attributes ?? {},
    updatedAt: overrides.updatedAt ?? '2026-01-01T00:00:00.000Z',
  };
}

function makeEdge(
  overrides: Partial<KnowledgeEdge> & Pick<KnowledgeEdge, 'id' | 'fromId' | 'toId' | 'relation'>
): KnowledgeEdge {
  return {
    id: overrides.id,
    fromId: overrides.fromId,
    toId: overrides.toId,
    relation: overrides.relation,
    weight: overrides.weight ?? 0.85,
    confidence: overrides.confidence ?? 0.9,
    ...(overrides.bidirectional !== undefined ? { bidirectional: overrides.bidirectional } : {}),
    ...(overrides.attributes !== undefined ? { attributes: overrides.attributes } : {}),
  };
}

describe('AdaptiveKnowledgeGraph', () => {
  it('supports dynamic node/edge upserts, neighbor lookup, stats, and node removal cascade', async () => {
    const graph = new AdaptiveKnowledgeGraph({ sourceId: 'primary', priority: 5 });

    await graph.upsertNodes([
      makeNode({ id: 'n1', kind: 'foundation', title: 'Quantitative Reasoning', tags: ['logic'] }),
      makeNode({ id: 'n2', kind: 'skill', title: 'Statistical Modeling', tags: ['analysis'] }),
      makeNode({ id: 'n3', kind: 'outcome', title: 'Research Synthesis', tags: ['research'] }),
    ]);

    await graph.upsertEdges([
      makeEdge({ id: 'e1', fromId: 'n1', toId: 'n2', relation: 'prerequisite_of', weight: 0.9 }),
      makeEdge({
        id: 'e2',
        fromId: 'n2',
        toId: 'n3',
        relation: 'complements',
        weight: 0.7,
        bidirectional: true,
      }),
    ]);

    const node = await graph.getNode('n2');
    assert.equal(node?.title, 'Statistical Modeling');

    const outNeighbors = await graph.getNeighbors('n1', { direction: 'out' });
    assert.equal(outNeighbors.length, 1);
    assert.equal(outNeighbors[0].node.id, 'n2');

    // Bidirectional edge e2 should appear as outgoing from n3 as well
    const n3Out = await graph.getNeighbors('n3', { direction: 'out' });
    assert.equal(n3Out.length, 1);
    assert.equal(n3Out[0].node.id, 'n2');

    const statsBefore = await graph.getStats();
    assert.equal(statsBefore.nodeCount, 3);
    assert.equal(statsBefore.edgeCount, 2);
    assert.equal(statsBefore.nodesByKind.skill, 1);
    assert.equal(statsBefore.edgesByRelation.prerequisite_of, 1);

    const removed = await graph.removeNode('n2');
    assert.equal(removed, true);
    assert.equal(await graph.getNode('n2'), null);

    const statsAfter = await graph.getStats();
    assert.equal(statsAfter.nodeCount, 2);
    assert.equal(statsAfter.edgeCount, 0);
  });

  it('ranks queries dynamically by targetWeights, tags, lexical text, embedding, and seed traversal', async () => {
    const graph = new AdaptiveKnowledgeGraph();
    await graph.upsertNodes([
      makeNode({
        id: 'seed',
        kind: 'foundation',
        title: 'Linear Algebra Core',
        summary: 'Vectors, matrices, and projections',
        tags: ['math', 'core'],
        weights: { quantitative: 0.9, systems: 0.2 },
        embedding: [0.9, 0.1, 0.0],
        confidence: 0.95,
      }),
      makeNode({
        id: 'target-strong',
        kind: 'skill',
        title: 'Applied Neural Optimization',
        summary: 'Gradient methods for representation learning',
        tags: ['ml', 'math', 'optimization'],
        weights: { quantitative: 0.92, modeling: 0.88 },
        embedding: [0.85, 0.5, 0.1],
        confidence: 0.9,
        attributes: { modality: 'interactive lab' },
      }),
      makeNode({
        id: 'target-weak',
        kind: 'skill',
        title: 'Historical Typography',
        summary: 'Print craft and editorial layout',
        tags: ['design', 'history'],
        weights: { aesthetics: 0.95, quantitative: 0.05 },
        embedding: [0.0, 0.0, 1.0],
        confidence: 0.95,
      }),
    ]);

    await graph.upsertEdges([
      makeEdge({
        id: 'e-seed-strong',
        fromId: 'seed',
        toId: 'target-strong',
        relation: 'leads_to',
        weight: 0.95,
        confidence: 0.92,
      }),
    ]);

    const matches = await graph.query({
      text: 'neural optimization gradient',
      requiredTags: ['math'],
      preferredTags: ['ml', 'optimization'],
      targetWeights: { quantitative: 0.9, modeling: 0.85 },
      embedding: [0.88, 0.45, 0.05],
      seedNodeIds: ['seed'],
      maxHops: 2,
      relations: ['leads_to'],
    });

    assert.equal(matches.length, 2);
    assert.equal(matches[0].node.id, 'target-strong');
    assert.ok(matches[0].score > matches[1].score);
    assert.ok(matches[0].scoreBreakdown.lexical > 0.4);
    assert.ok(matches[0].scoreBreakdown.weights > 0.9);
    assert.ok(matches[0].scoreBreakdown.embedding > 0.9);
    assert.ok(matches[0].scoreBreakdown.traversal > 0.6);
    assert.equal(matches[0].path?.length, 1);
    assert.equal(matches[0].path?.[0].id, 'e-seed-strong');
    assert.ok(matches[0].rationale && matches[0].rationale.includes('weights='));
  });

  it('discovers multi-hop bridge routes when a direct prerequisite node or edge is blocked', async () => {
    const graph = new AdaptiveKnowledgeGraph();
    await graph.upsertNodes([
      makeNode({ id: 'start', kind: 'foundation', title: 'Foundational Computing', confidence: 0.95 }),
      makeNode({ id: 'direct-gate', kind: 'credential', title: 'Accelerated Track', confidence: 0.9 }),
      makeNode({ id: 'bridge-a', kind: 'module', title: 'Bridge Workshop A', confidence: 0.88 }),
      makeNode({ id: 'bridge-b', kind: 'credential', title: 'Applied Portfolio', confidence: 0.86 }),
      makeNode({ id: 'goal', kind: 'outcome', title: 'Systems Architect', confidence: 0.92 }),
    ]);

    await graph.upsertEdges([
      makeEdge({ id: 'e1', fromId: 'start', toId: 'direct-gate', relation: 'leads_to', weight: 0.95, confidence: 0.95 }),
      makeEdge({ id: 'e2', fromId: 'direct-gate', toId: 'goal', relation: 'qualifies_for', weight: 0.95, confidence: 0.95 }),
      makeEdge({ id: 'e3', fromId: 'start', toId: 'bridge-a', relation: 'leads_to', weight: 0.82, confidence: 0.88 }),
      makeEdge({ id: 'e4', fromId: 'bridge-a', toId: 'bridge-b', relation: 'builds', weight: 0.84, confidence: 0.9 }),
      makeEdge({ id: 'e5', fromId: 'bridge-b', toId: 'goal', relation: 'qualifies_for', weight: 0.86, confidence: 0.9 }),
    ]);

    const allPaths = await graph.findPaths('start', 'goal', { maxPaths: 2 });
    assert.equal(allPaths.length, 2);
    assert.deepEqual(
      allPaths[0].nodes.map((n) => n.id),
      ['start', 'direct-gate', 'goal']
    );

    // Block the direct route and verify bridge discovery
    const bridgePaths = await graph.findPaths('start', 'goal', {
      blockedNodeIds: ['direct-gate'],
      maxPaths: 2,
    });
    assert.equal(bridgePaths.length, 1);
    assert.deepEqual(
      bridgePaths[0].nodes.map((n) => n.id),
      ['start', 'bridge-a', 'bridge-b', 'goal']
    );
    assert.equal(bridgePaths[0].hops, 3);
  });

  it('evaluates hard filters and soft penalties across constraint operators including custom rules', async () => {
    const graph = new AdaptiveKnowledgeGraph({
      customConstraintEvaluators: {
        'skill-band': (val, rule) => {
          if (typeof val !== 'number' || typeof rule.value !== 'number') return false;
          return Math.abs(val - rule.value) <= 2;
        },
      },
    });

    await graph.upsertNodes([
      makeNode({
        id: 'ideal',
        title: 'Adaptive Curriculum A',
        tags: ['remote', 'async'],
        confidence: 0.9,
        attributes: {
          cost: 200,
          region: 'global',
          formats: ['video', 'lab'],
          level: 3,
          status: 'active',
        },
      }),
      makeNode({
        id: 'soft-penalized',
        title: 'Adaptive Curriculum B',
        tags: ['remote'],
        confidence: 0.9,
        attributes: {
          cost: 450,
          region: 'global',
          formats: ['video'],
          level: 3,
          status: 'active',
        },
      }),
      makeNode({
        id: 'hard-excluded',
        title: 'Adaptive Curriculum C',
        tags: ['remote'],
        confidence: 0.95,
        attributes: {
          cost: 1200,
          region: 'restricted',
          formats: ['in-person'],
          level: 9,
          status: 'archived',
        },
      }),
    ]);

    const constraints: ConstraintSet = {
      updatedAt: '2026-01-01T00:00:00.000Z',
      rules: [
        {
          id: 'max-cost',
          category: 'budget',
          key: 'cost',
          operator: CONSTRAINT_OPERATORS.LTE,
          value: 500,
          severity: 'hard',
        },
        {
          id: 'not-archived',
          category: 'availability',
          key: 'status',
          operator: CONSTRAINT_OPERATORS.NEQ,
          value: 'archived',
          severity: 'hard',
        },
        {
          id: 'allowed-regions',
          category: 'access',
          key: 'region',
          operator: CONSTRAINT_OPERATORS.IN,
          value: ['global', 'eu'],
          severity: 'hard',
        },
        {
          id: 'skill-band',
          category: 'difficulty',
          key: 'level',
          operator: CONSTRAINT_OPERATORS.CUSTOM,
          value: 3,
          severity: 'hard',
        },
        {
          id: 'preferred-budget',
          category: 'budget',
          key: 'cost',
          operator: CONSTRAINT_OPERATORS.LT,
          value: 300,
          severity: 'soft',
          weight: 0.3,
        },
        {
          id: 'preferred-lab',
          category: 'format',
          key: 'formats',
          operator: CONSTRAINT_OPERATORS.CONTAINS,
          value: 'lab',
          severity: 'soft',
          weight: 0.2,
        },
      ],
    };

    const matches = await graph.query({
      text: 'Adaptive Curriculum',
      constraints,
    });

    assert.equal(matches.length, 2);
    assert.equal(matches[0].node.id, 'ideal');
    assert.equal(matches[1].node.id, 'soft-penalized');
    assert.equal(matches[0].scoreBreakdown.softConstraintPenalty, undefined);
    assert.ok((matches[1].scoreBreakdown.softConstraintPenalty ?? 0) >= 0.49);
    assert.ok(matches[0].score > matches[1].score);
  });

  it('dynamically updates query and path rankings via reinforceKnowledge', async () => {
    const graph = new AdaptiveKnowledgeGraph();
    await graph.upsertNodes([
      makeNode({ id: 'entry', title: 'Entry Concept', confidence: 0.9 }),
      makeNode({
        id: 'route-a',
        title: 'Applied Track Alpha',
        tags: ['applied'],
        weights: { practice: 0.5 },
        confidence: 0.8,
      }),
      makeNode({
        id: 'route-b',
        title: 'Applied Track Beta',
        tags: ['applied'],
        weights: { practice: 0.5 },
        confidence: 0.72,
      }),
      makeNode({ id: 'exit', title: 'Capstone Milestone', confidence: 0.9 }),
    ]);

    await graph.upsertEdges([
      makeEdge({ id: 'ea1', fromId: 'entry', toId: 'route-a', relation: 'leads_to', weight: 0.85, confidence: 0.85 }),
      makeEdge({ id: 'ea2', fromId: 'route-a', toId: 'exit', relation: 'leads_to', weight: 0.85, confidence: 0.85 }),
      makeEdge({ id: 'eb1', fromId: 'entry', toId: 'route-b', relation: 'leads_to', weight: 0.75, confidence: 0.75 }),
      makeEdge({ id: 'eb2', fromId: 'route-b', toId: 'exit', relation: 'leads_to', weight: 0.75, confidence: 0.75 }),
    ]);

    const pathsBefore = await graph.findPaths('entry', 'exit');
    assert.equal(pathsBefore[0].nodes[1].id, 'route-a');

    // Outcome refutes route-a and validates route-b
    await graph.reinforceKnowledge(['route-a'], ['ea1', 'ea2'], -0.35, 'High learner drop-off');
    const report = await graph.reinforceKnowledge(
      ['route-b'],
      ['eb1', 'eb2'],
      0.22,
      'Strong mastery outcomes',
      { targetWeights: { practice: 0.95 } }
    );

    assert.deepEqual(report.updatedNodeIds, ['route-b']);
    assert.deepEqual(report.updatedEdgeIds, ['eb1', 'eb2']);

    const pathsAfter = await graph.findPaths('entry', 'exit');
    assert.equal(pathsAfter[0].nodes[1].id, 'route-b');

    const queryAfter = await graph.query({
      preferredTags: ['applied'],
      targetWeights: { practice: 0.95 },
    });
    assert.equal(queryAfter[0].node.id, 'route-b');
  });
});

describe('KnowledgeLayer federation & snapshot-loader', () => {
  it('federates multiple adapters by priority, deduplicates matches, traverses cross-adapter paths, and emits bus events', async () => {
    const bus = new AEIEventBus();
    const events: AEIMessageEnvelope[] = [];
    bus.subscribe('knowledge.*', (env) => {
      events.push(env);
    });

    const primaryStore = new AdaptiveKnowledgeGraph({
      sourceId: 'curated-store',
      name: 'Curated Store',
      priority: 10,
    });
    const secondaryStore = new AdaptiveKnowledgeGraph({
      sourceId: 'community-store',
      name: 'Community Store',
      priority: 5,
    });

    const layer = new KnowledgeLayer({ eventBus: bus });
    layer.registerAdapter(secondaryStore);
    layer.registerAdapter(primaryStore);

    await layer.upsertNodes(
      [
        makeNode({
          id: 'shared-1',
          title: 'Data Structures',
          tags: ['cs', 'core'],
          confidence: 0.92,
          sourceId: 'curated-store',
        }),
        makeNode({
          id: 'curated-only',
          title: 'Algorithms',
          tags: ['cs'],
          confidence: 0.88,
          sourceId: 'curated-store',
        }),
      ],
      'curated-store'
    );

    await layer.upsertEdges(
      [
        makeEdge({
          id: 'cur-edge',
          fromId: 'shared-1',
          toId: 'curated-only',
          relation: 'prerequisite_of',
          weight: 0.9,
        }),
      ],
      'curated-store'
    );

    await secondaryStore.upsertNodes([
      makeNode({
        id: 'shared-1',
        title: 'Data Structures (Community)',
        tags: ['algorithms', 'interview'],
        confidence: 0.7,
        sourceId: 'community-store',
      }),
      makeNode({
        id: 'community-goal',
        title: 'Distributed Systems Lab',
        tags: ['systems'],
        confidence: 0.86,
        sourceId: 'community-store',
      }),
    ]);

    await secondaryStore.upsertEdges([
      makeEdge({
        id: 'cross-edge',
        fromId: 'curated-only',
        toId: 'community-goal',
        relation: 'prepares_for',
        weight: 0.88,
        confidence: 0.88,
      }),
    ]);

    // Federated query deduplicates shared-1 while keeping higher-priority node & merged tags
    const matches = await layer.query({
      text: 'Data Structures',
      preferredTags: ['core', 'interview'],
    });
    assert.equal(matches.length, 1);
    assert.equal(matches[0].node.id, 'shared-1');
    assert.equal(matches[0].node.title, 'Data Structures');
    assert.ok(matches[0].matchedTags.includes('core'));
    assert.ok(matches[0].matchedTags.includes('interview'));
    assert.ok(matches[0].rationale?.includes('federated from'));

    // Cross-adapter pathfinding spanning curated-store -> community-store
    const federatedPaths = await layer.findPaths('shared-1', 'community-goal');
    assert.equal(federatedPaths.length, 1);
    assert.deepEqual(
      federatedPaths[0].nodes.map((n) => n.id),
      ['shared-1', 'curated-only', 'community-goal']
    );

    // Federated reinforcement + event bus verification
    const reports = await layer.reinforceKnowledge(
      ['community-goal'],
      ['cross-edge'],
      0.1,
      'Verified by cohort completion'
    );
    assert.equal(reports.length, 2);

    const topics = events.map((e) => e.topic);
    assert.ok(topics.includes('knowledge.adapter_registered'));
    assert.ok(topics.includes('knowledge.nodes_upserted'));
    assert.ok(topics.includes('knowledge.edges_upserted'));
    assert.ok(topics.includes('knowledge.reinforced'));

    const stats = await layer.getStats();
    assert.equal(stats.sourceCount, 2);
    assert.equal(stats.nodeCount, 4);
    assert.equal(stats.edgeCount, 2);

    assert.equal(layer.unregisterAdapter('community-store'), true);
    assert.equal(layer.listAdapters().length, 1);
  });

  it('ingests arbitrary records declaratively and roundtrips graph snapshots', async () => {
    const store = new AdaptiveKnowledgeGraph({ sourceId: 'catalog-store', priority: 8 });
    const layer = new KnowledgeLayer({ adapters: [store] });

    interface ExternalCatalogRow {
      readonly code: string;
      readonly category: string;
      readonly label: string;
      readonly summary: string;
      readonly keywords: string;
      readonly scores: { readonly analytical: number; readonly creative: number };
      readonly prereqs: readonly string[];
      readonly hours: number;
    }

    const externalRows: readonly ExternalCatalogRow[] = [
      {
        code: 'mod-101',
        category: 'foundation',
        label: 'Computational Thinking',
        summary: 'Decomposition and algorithmic logic',
        keywords: 'logic, computation, problem-solving',
        scores: { analytical: 0.9, creative: 0.4 },
        prereqs: [],
        hours: 12,
      },
      {
        code: 'mod-201',
        category: 'specialization',
        label: 'Interactive Simulation Design',
        summary: 'Modeling dynamic environments',
        keywords: 'simulation, modeling, design',
        scores: { analytical: 0.75, creative: 0.85 },
        prereqs: ['mod-101'],
        hours: 20,
      },
    ];

    const ingestResult = await ingestRecords(layer, {
      nodeRecords: externalRows,
      nodeMapping: {
        id: 'code',
        kind: 'category',
        title: 'label',
        summary: 'summary',
        tags: 'keywords',
        weightFields: {
          analytical: 'scores.analytical',
          creative: 'scores.creative',
        },
        attributeFields: ['hours', 'category'],
        derivedEdges: [
          {
            targetIds: 'prereqs',
            relation: 'prerequisite_of',
            direction: 'from_target_to_record',
            weight: 0.9,
          },
        ],
      },
    });

    assert.equal(ingestResult.nodesIngested, 2);
    assert.equal(ingestResult.edgesIngested, 1);

    const snapshot = await exportGraphSnapshot(store);
    assert.equal(snapshot.nodes.length, 2);
    assert.equal(snapshot.edges.length, 1);
    assert.equal(snapshot.stats.nodeCount, 2);

    const clonedStore = new AdaptiveKnowledgeGraph({ sourceId: 'cloned-store' });
    const importResult = await importGraphSnapshot(clonedStore, snapshot, {
      mode: 'replace',
      overrideSourceId: 'cloned-store',
    });

    assert.equal(importResult.nodesImported, 2);
    assert.equal(importResult.edgesImported, 1);

    const restoredPaths = await clonedStore.findPaths('mod-101', 'mod-201');
    assert.equal(restoredPaths.length, 1);
    assert.equal(restoredPaths[0].edges[0].relation, 'prerequisite_of');
  });
});

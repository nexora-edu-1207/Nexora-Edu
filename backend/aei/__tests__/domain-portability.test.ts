import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AdaptiveKnowledgeGraph,
  CONSTRAINT_OPERATORS,
  GOVERNANCE_DECISIONS,
  KnowledgeLayer,
  createAEI,
  exportGraphSnapshot,
  importGraphSnapshot,
  ingestRecords,
  negotiateCapabilities,
} from '../index.ts';
import type {
  AEIRequest,
  AdaptiveRecommendation,
  EngineExecutionContext,
  GovernanceRule,
  IntelligenceEngine,
  RuleEvaluator,
} from '../index.ts';

interface CulinaryRecord {
  readonly slug: string;
  readonly category: string;
  readonly dishTitle: string;
  readonly notes: string;
  readonly flavorTags: readonly string[];
  readonly sensoryWeights: Record<string, number>;
  readonly allergens: readonly string[];
  readonly primaryAllergen: string;
  readonly prepMinutes: number;
  readonly nextSlugs: readonly string[];
}

interface MaritimeRecord {
  readonly chartId: string;
  readonly nodeType: string;
  readonly legName: string;
  readonly briefing: string;
  readonly tags: string;
  readonly navWeights: Record<string, number>;
  readonly draftMeters: number;
  readonly maxSeaState: number;
}

interface MaritimeLegRecord {
  readonly from: string;
  readonly to: string;
  readonly rel: string;
  readonly weight: number;
}

interface SpaceAgRecord {
  readonly moduleCode: string;
  readonly kind: string;
  readonly label: string;
  readonly summary: string;
  readonly biomes: readonly string[];
  readonly gravityToleranceG: number;
  readonly waterRecoveryRatio: number;
}

test('Domain portability: arbitrary Culinary Arts, Maritime Navigation & Space Agriculture ontologies work end-to-end with zero AEI code edits', async () => {
  // 1. Ingest Culinary Arts via ingestRecords + derivedEdges
  const culinaryGraph = new AdaptiveKnowledgeGraph({
    sourceId: 'culinary-catalog',
    name: 'Global Culinary Traditions',
    priority: 10,
  });

  const culinaryRecords: CulinaryRecord[] = [
    {
      slug: 'cul-knife-mise',
      category: 'technique',
      dishTitle: 'Precision Knife Cuts & Mise en Place',
      notes: 'Brunoise, julienne, and kitchen station organization.',
      flavorTags: ['culinary', 'technique', 'foundations', 'tactile'],
      sensoryWeights: { tactile: 0.92, precision: 0.88, fermentation: 0.1 },
      allergens: [],
      primaryAllergen: 'none',
      prepMinutes: 35,
      nextSlugs: ['cul-dashi-umami', 'cul-emulsion-direct'],
    },
    {
      slug: 'cul-emulsion-direct',
      category: 'sauce',
      dishTitle: 'Classic Beurre Monte & Shellfish Bisque',
      notes: 'High-heat shell reduction and butter emulsion.',
      flavorTags: ['culinary', 'french', 'sauce', 'shellfish'],
      sensoryWeights: { richness: 0.9, classic: 0.85, tactile: 0.7 },
      allergens: ['shellfish', 'dairy'],
      primaryAllergen: 'shellfish',
      prepMinutes: 75,
      nextSlugs: ['cul-kaiseki-plating'],
    },
    {
      slug: 'cul-dashi-umami',
      category: 'fermentation',
      dishTitle: 'Koji Fermentation & Kombu Dashi Extraction',
      notes: 'Enzymatic amino-acid extraction without animal allergens.',
      flavorTags: ['culinary', 'fermentation', 'umami', 'botanical'],
      sensoryWeights: { fermentation: 0.95, botanical: 0.9, tactile: 0.8 },
      allergens: [],
      primaryAllergen: 'none',
      prepMinutes: 45,
      nextSlugs: ['cul-botanical-glaze'],
    },
    {
      slug: 'cul-botanical-glaze',
      category: 'sauce',
      dishTitle: 'Miso-Yuzu Botanical Glaze',
      notes: 'Fermented soy-free chickpea miso reduction for plating.',
      flavorTags: ['culinary', 'fermentation', 'sauce', 'botanical'],
      sensoryWeights: { fermentation: 0.9, botanical: 0.92, precision: 0.82 },
      allergens: [],
      primaryAllergen: 'none',
      prepMinutes: 30,
      nextSlugs: ['cul-kaiseki-plating'],
    },
    {
      slug: 'cul-kaiseki-plating',
      category: 'composition',
      dishTitle: 'Seasonal Kaiseki Plating & Harmony',
      notes: 'Temperature, texture, and ceramic balance.',
      flavorTags: ['culinary', 'composition', 'plating'],
      sensoryWeights: { precision: 0.94, botanical: 0.75, classic: 0.7 },
      allergens: [],
      primaryAllergen: 'none',
      prepMinutes: 40,
      nextSlugs: [],
    },
  ];

  const culinaryIngest = await ingestRecords(culinaryGraph, {
    nodeRecords: culinaryRecords,
    nodeMapping: {
      id: 'slug',
      kind: 'category',
      title: 'dishTitle',
      summary: 'notes',
      tags: 'flavorTags',
      weights: 'sensoryWeights',
      confidence: 0.88,
      attributeFields: ['allergens', 'primaryAllergen', 'prepMinutes'],
      derivedEdges: [
        {
          targetIds: 'nextSlugs',
          relation: 'leads_to',
          weight: 0.85,
          confidence: 0.88,
        },
      ],
    },
  });

  assert.equal(culinaryIngest.nodesIngested, 5);
  assert.equal(culinaryIngest.edgesIngested, 5);

  // 2. Export Culinary snapshot & import into a fresh KnowledgeLayer graph (snapshot-loader roundtrip)
  const snapshot = await exportGraphSnapshot(culinaryGraph);
  assert.equal(snapshot.nodes.length, 5);
  assert.equal(snapshot.edges.length, 5);

  const importedCulinaryGraph = new AdaptiveKnowledgeGraph({
    sourceId: 'culinary-imported',
    priority: 12,
  });
  const importRes = await importGraphSnapshot(importedCulinaryGraph, snapshot, {
    mode: 'replace',
    overrideSourceId: 'culinary-imported',
  });
  assert.equal(importRes.nodesImported, 5);
  assert.equal(importRes.edgesImported, 5);

  // 3. Ingest Maritime Navigation + Space Agriculture into separate adapters
  const maritimeGraph = new AdaptiveKnowledgeGraph({
    sourceId: 'maritime-charts',
    priority: 10,
  });

  const maritimeNodes: MaritimeRecord[] = [
    {
      chartId: 'nav-harbor-departure',
      nodeType: 'waypoint',
      legName: 'Tidal Harbor Pilotage Departure',
      briefing: 'Shallow bar transit using range markers and lead line.',
      tags: 'maritime,pilotage,coastal',
      navWeights: { coastal: 0.9, celestial: 0.2, safety: 0.95 },
      draftMeters: 2.1,
      maxSeaState: 2,
    },
    {
      chartId: 'nav-exposed-strait',
      nodeType: 'passage',
      legName: 'Exposed Shoal Shortcut Strait',
      briefing: 'Fast direct strait subject to heavy breaking swell.',
      tags: 'maritime,passage,shortcut',
      navWeights: { coastal: 0.7, speed: 0.95 },
      draftMeters: 4.5,
      maxSeaState: 6,
    },
    {
      chartId: 'nav-leeward-channel',
      nodeType: 'channel',
      legName: 'Leeward Archipelago Protected Channel',
      briefing: 'Sheltered deep channel avoiding outer shoals.',
      tags: 'maritime,pilotage,sheltered',
      navWeights: { coastal: 0.85, safety: 0.92 },
      draftMeters: 2.4,
      maxSeaState: 2,
    },
    {
      chartId: 'nav-celestial-fix',
      nodeType: 'observation',
      legName: 'Sextant Noon-Sight & Star Fix',
      briefing: 'Running fix via solar meridian altitude and chronometer.',
      tags: 'maritime,celestial,offshore',
      navWeights: { celestial: 0.96, safety: 0.9 },
      draftMeters: 2.0,
      maxSeaState: 3,
    },
    {
      chartId: 'nav-open-anchorage',
      nodeType: 'anchorage',
      legName: 'Outer Atoll Protected Anchorage',
      briefing: 'Coral pass entry at slack tide.',
      tags: 'maritime,anchorage,offshore',
      navWeights: { safety: 0.94, coastal: 0.8 },
      draftMeters: 2.2,
      maxSeaState: 2,
    },
  ];

  const maritimeEdges: MaritimeLegRecord[] = [
    { from: 'nav-harbor-departure', to: 'nav-exposed-strait', rel: 'direct_route', weight: 0.95 },
    { from: 'nav-exposed-strait', to: 'nav-open-anchorage', rel: 'direct_route', weight: 0.95 },
    { from: 'nav-harbor-departure', to: 'nav-leeward-channel', rel: 'sheltered_route', weight: 0.82 },
    { from: 'nav-leeward-channel', to: 'nav-celestial-fix', rel: 'navigates_to', weight: 0.84 },
    { from: 'nav-celestial-fix', to: 'nav-open-anchorage', rel: 'approaches', weight: 0.86 },
  ];

  await ingestRecords(maritimeGraph, {
    nodeRecords: maritimeNodes,
    nodeMapping: {
      id: 'chartId',
      kind: 'nodeType',
      title: 'legName',
      summary: 'briefing',
      tags: 'tags',
      weights: 'navWeights',
      confidence: 0.9,
      attributeFields: ['draftMeters', 'maxSeaState'],
    },
    edgeRecords: maritimeEdges,
    edgeMapping: {
      fromId: 'from',
      toId: 'to',
      relation: 'rel',
      weight: 'weight',
      confidence: 0.9,
    },
  });

  const spaceAgGraph = new AdaptiveKnowledgeGraph({
    sourceId: 'space-ag-db',
    priority: 9,
  });

  const spaceAgRecords: SpaceAgRecord[] = [
    {
      moduleCode: 'sag-hydro-loop',
      kind: 'cultivar_system',
      label: 'Closed-Loop Aeroponic Dwarf Wheat Chamber',
      summary: 'High-efficiency orbital biomass recycling with 98% water recovery.',
      biomes: ['space-agriculture', 'hydroponics', 'closed-loop'],
      gravityToleranceG: 0.01,
      waterRecoveryRatio: 0.98,
    },
    {
      moduleCode: 'sag-regolith-bio',
      kind: 'soil_protocol',
      label: 'Martian Regolith Perchlorate Bioremediation',
      summary: 'Microbial rhizosphere conditioning for mineral substrates.',
      biomes: ['space-agriculture', 'regolith', 'microbiology'],
      gravityToleranceG: 0.38,
      waterRecoveryRatio: 0.84,
    },
  ];

  await ingestRecords(spaceAgGraph, {
    nodeRecords: spaceAgRecords,
    nodeMapping: {
      id: 'moduleCode',
      kind: 'kind',
      title: 'label',
      summary: 'summary',
      tags: 'biomes',
      weightFields: {
        waterRecoveryRatio: 'waterRecoveryRatio',
        microgravityFit: (r) => (r.gravityToleranceG <= 0.1 ? 0.95 : 0.45),
      },
      confidence: 0.87,
      attributeFields: ['gravityToleranceG', 'waterRecoveryRatio'],
    },
  });

  // Federated KnowledgeLayer hosting all three arbitrary domains
  const knowledgeLayer = new KnowledgeLayer({
    adapters: [importedCulinaryGraph, maritimeGraph, spaceAgGraph],
  });

  // 4. Verify multi-hop bridge pathfinding across arbitrary domains
  // Culinary: bypass 'cul-emulsion-direct' (shellfish allergen) via 3-hop botanical fermentation bridge
  const culinaryPaths = await knowledgeLayer.findPaths('cul-knife-mise', 'cul-kaiseki-plating', {
    blockedNodeIds: ['cul-emulsion-direct'],
    maxDepth: 5,
  });
  assert.ok(culinaryPaths.length >= 1, 'Expected bridge path bypassing shellfish sauce node');
  const culinaryIds = culinaryPaths[0].nodes.map((n) => n.id);
  assert.deepEqual(culinaryIds, [
    'cul-knife-mise',
    'cul-dashi-umami',
    'cul-botanical-glaze',
    'cul-kaiseki-plating',
  ]);

  // Maritime: bypass deep/rough 'nav-exposed-strait' using constraint filtering (maxSeaState <= 3)
  const maritimeSafePaths = await maritimeGraph.findPaths(
    'nav-harbor-departure',
    'nav-open-anchorage',
    {
      maxDepth: 5,
      constraints: {
        updatedAt: '2026-12-05T10:00:00.000Z',
        rules: [
          {
            id: 'calm-seas-only',
            category: 'weather',
            key: 'maxSeaState',
            operator: CONSTRAINT_OPERATORS.LTE,
            value: 3,
            severity: 'hard',
          },
        ],
      },
    }
  );
  assert.ok(maritimeSafePaths.length >= 1, 'Expected sheltered multi-hop maritime bridge path');
  assert.deepEqual(
    maritimeSafePaths[0].nodes.map((n) => n.id),
    [
      'nav-harbor-departure',
      'nav-leeward-channel',
      'nav-celestial-fix',
      'nav-open-anchorage',
    ]
  );

  // 5. Register fresh dynamic domain engines & test capability negotiation
  const culinaryEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'culinary-mentor-engine',
      name: 'Culinary Mentor Engine',
      version: '1.0.0',
      description: 'Designs menus and technique sequences.',
      capabilities: [
        {
          id: 'culinary.menu_composition',
          domain: 'culinary',
          description: 'Menu & flavor pairing guidance',
          supportedIntents: ['compose.*', 'recommend.*'],
          basePriority: 0.9,
          tags: ['culinary', 'fermentation', 'sauce'],
        },
      ],
      requiredPermissions: [{ scope: 'knowledge', actions: ['read'] }],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: (req) => (req.intent.domains.includes('culinary') ? 0.94 : 0.1),
    execute: async (ctx: EngineExecutionContext) => {
      const matches = await ctx.knowledge.query({
        preferredTags: ['culinary', ...ctx.request.intent.domains],
        limit: 5,
      });
      const recs: AdaptiveRecommendation[] = matches.map((m) => ({
        recommendationId: `crec-${m.node.id}`,
        engineId: 'culinary-mentor-engine',
        kind: m.node.kind,
        title: m.node.title,
        description: m.node.summary ?? m.node.title,
        score: Math.max(0.55, m.score),
        confidence: m.node.confidence,
        uncertainty: 0.18,
        tags: [...m.node.tags],
        preferenceAlignment: { ...m.node.weights },
        knowledgeNodeIds: [m.node.id],
        rationale: `Culinary candidate ${m.node.id}`,
        metadata: { ...m.node.attributes },
      }));
      return {
        engineId: 'culinary-mentor-engine',
        status: 'ok',
        recommendations: recs,
        reasoningSteps: [
          {
            stepId: `step-cul-${ctx.request.requestId}`,
            engineId: 'culinary-mentor-engine',
            order: 1,
            operation: 'culinary.query',
            summary: `Selected ${recs.length} culinary technique nodes.`,
            inputsUsed: ['domain:culinary'],
            evidenceIds: recs.flatMap((r) => r.knowledgeNodeIds ?? []),
            confidence: 0.88,
          },
        ],
        confidence: 0.88,
        uncertainty: 0.18,
        durationMs: 2,
      };
    },
  };

  const maritimeEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'maritime-helm-engine',
      name: 'Maritime Helm Engine',
      version: '1.0.0',
      description: 'Plans coastal pilotage and celestial voyage legs.',
      capabilities: [
        {
          id: 'maritime.voyage_planning',
          domain: 'maritime',
          description: 'Route & celestial navigation guidance',
          supportedIntents: ['plot.*', 'recommend.*'],
          basePriority: 0.9,
          tags: ['maritime', 'pilotage', 'celestial'],
        },
      ],
      requiredPermissions: [{ scope: 'knowledge', actions: ['read'] }],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: (req) => (req.intent.domains.includes('maritime') ? 0.93 : 0.1),
    execute: async (ctx: EngineExecutionContext) => {
      const matches = await ctx.knowledge.query({
        preferredTags: ['maritime', ...ctx.request.intent.domains],
        limit: 5,
      });
      const recs: AdaptiveRecommendation[] = matches.map((m) => ({
        recommendationId: `mrec-${m.node.id}`,
        engineId: 'maritime-helm-engine',
        kind: m.node.kind,
        title: m.node.title,
        description: m.node.summary ?? m.node.title,
        score: Math.max(0.55, m.score),
        confidence: m.node.confidence,
        uncertainty: 0.2,
        tags: [...m.node.tags],
        preferenceAlignment: { ...m.node.weights },
        knowledgeNodeIds: [m.node.id],
        rationale: `Maritime waypoint ${m.node.id}`,
        metadata: { ...m.node.attributes },
      }));
      return {
        engineId: 'maritime-helm-engine',
        status: 'ok',
        recommendations: recs,
        reasoningSteps: [
          {
            stepId: `step-nav-${ctx.request.requestId}`,
            engineId: 'maritime-helm-engine',
            order: 1,
            operation: 'maritime.chart_query',
            summary: `Evaluated ${recs.length} maritime chart legs.`,
            inputsUsed: ['domain:maritime'],
            evidenceIds: recs.flatMap((r) => r.knowledgeNodeIds ?? []),
            confidence: 0.89,
          },
        ],
        confidence: 0.89,
        uncertainty: 0.2,
        durationMs: 2,
      };
    },
  };

  const spaceAgEngine: IntelligenceEngine = {
    manifest: {
      engineId: 'astro-agronomy-engine',
      name: 'Astro-Agronomy Engine',
      version: '1.0.0',
      description: 'Designs closed-loop orbital and regolith cultivation plans.',
      capabilities: [
        {
          id: 'space_ag.cultivation',
          domain: 'space-agriculture',
          description: 'Microgravity hydroponics and regolith protocols',
          supportedIntents: ['cultivate.*', 'recommend.*'],
          basePriority: 0.9,
          tags: ['space-agriculture', 'hydroponics', 'regolith'],
        },
      ],
      requiredPermissions: [{ scope: 'knowledge', actions: ['read'] }],
      defaultTimeoutMs: 2000,
    },
    assessRelevance: (req) => (req.intent.domains.includes('space-agriculture') ? 0.95 : 0.05),
    execute: async (ctx: EngineExecutionContext) => {
      const matches = await ctx.knowledge.query({
        preferredTags: ['space-agriculture'],
        limit: 4,
      });
      return {
        engineId: 'astro-agronomy-engine',
        status: 'ok',
        recommendations: matches.map((m) => ({
          recommendationId: `srec-${m.node.id}`,
          engineId: 'astro-agronomy-engine',
          kind: m.node.kind,
          title: m.node.title,
          description: m.node.summary ?? m.node.title,
          score: Math.max(0.6, m.score),
          confidence: m.node.confidence,
          uncertainty: 0.19,
          tags: [...m.node.tags],
          preferenceAlignment: { ...m.node.weights },
          knowledgeNodeIds: [m.node.id],
          rationale: `Space-ag cultivar ${m.node.id}`,
          metadata: { ...m.node.attributes },
        })),
        reasoningSteps: [
          {
            stepId: `step-sag-${ctx.request.requestId}`,
            engineId: 'astro-agronomy-engine',
            order: 1,
            operation: 'biosphere.match',
            summary: 'Matched space agriculture protocols.',
            inputsUsed: ['domain:space-agriculture'],
            evidenceIds: matches.map((m) => m.node.id),
            confidence: 0.87,
          },
        ],
        confidence: 0.87,
        uncertainty: 0.19,
        durationMs: 2,
      };
    },
  };

  // Direct capability negotiation check for custom non-STEM intents
  const voyageReq: AEIRequest = {
    requestId: 'req-cap-voyage',
    correlationId: 'corr-cap-voyage',
    learnerId: 'sailor-1',
    intent: {
      action: 'plot.voyage',
      domains: ['maritime', 'celestial'],
      facetWeights: { celestial: 0.9, pilotage: 0.7 },
    },
    payload: {},
    timestamp: '2026-12-05T11:00:00.000Z',
  };
  const negotiation = negotiateCapabilities(voyageReq, [
    culinaryEngine.manifest,
    maritimeEngine.manifest,
    spaceAgEngine.manifest,
  ]);
  assert.equal(negotiation.satisfied, true);
  assert.deepEqual(negotiation.selectedEngineIds, ['maritime-helm-engine']);

  const aei = createAEI({ knowledgeLayer });
  aei.registerEngine(culinaryEngine);
  aei.registerEngine(maritimeEngine);
  aei.registerEngine(spaceAgEngine);

  // 6. Personalization across two distinct Culinary learners
  await aei.contextManager.getOrCreateContext('chef-botanical', {
    tags: ['culinary', 'fermentation', 'botanical'],
    interestScores: { fermentation: 0.95, botanical: 0.92 },
    preferences: {
      weights: { fermentation: 0.65, botanical: 0.35 },
      confidence: 0.85,
      uncertainty: 0.15,
    },
    constraints: {
      rules: [
        {
          id: 'no-shellfish-allergen',
          category: 'allergen',
          key: 'primaryAllergen',
          operator: CONSTRAINT_OPERATORS.NOT_IN,
          value: ['shellfish', 'peanut'],
          severity: 'hard',
        },
        {
          id: 'quick-prep',
          category: 'time',
          key: 'prepMinutes',
          operator: CONSTRAINT_OPERATORS.LTE,
          value: 45,
          severity: 'soft',
          weight: 0.8,
        },
      ],
    },
  });

  await aei.contextManager.getOrCreateContext('chef-classic', {
    tags: ['culinary', 'french', 'sauce'],
    interestScores: { classic: 0.95, richness: 0.9 },
    preferences: {
      weights: { classic: 0.7, richness: 0.3 },
      confidence: 0.85,
      uncertainty: 0.15,
    },
  });

  const respBotanical = await aei.process({
    requestId: 'req-chef-botanical',
    correlationId: 'corr-chef-botanical',
    learnerId: 'chef-botanical',
    intent: {
      action: 'compose.menu',
      domains: ['culinary'],
      goal: 'Compose plant-based fermented tasting course',
    },
    payload: {},
    timestamp: '2026-12-05T11:05:00.000Z',
  });

  const respClassic = await aei.process({
    requestId: 'req-chef-classic',
    correlationId: 'corr-chef-classic',
    learnerId: 'chef-classic',
    intent: {
      action: 'compose.menu',
      domains: ['culinary'],
      goal: 'Compose classic French sauce course',
    },
    payload: {},
    timestamp: '2026-12-05T11:06:00.000Z',
  });

  assert.equal(respBotanical.status, 'ok');
  assert.equal(respClassic.status, 'ok');
  assert.ok(
    respBotanical.recommendations.every(
      (r) => r.recommendationId !== 'crec-cul-emulsion-direct'
    ),
    'Shellfish bisque must be filtered out for chef-botanical'
  );
  assert.equal(
    respClassic.recommendations[0].recommendationId,
    'crec-cul-emulsion-direct',
    'Classic French sauce should rank top for chef-classic'
  );

  // Space agriculture execution works seamlessly on the exact same AEI instance
  const respSpaceAg = await aei.process({
    requestId: 'req-space-ag',
    correlationId: 'corr-space-ag',
    learnerId: 'agronomist-orbital',
    intent: {
      action: 'cultivate.biosphere',
      domains: ['space-agriculture'],
      goal: 'Design microgravity closed-loop wheat crop',
    },
    payload: {},
    timestamp: '2026-12-05T11:07:00.000Z',
  });
  assert.equal(respSpaceAg.status, 'ok');
  assert.equal(respSpaceAg.recommendations[0].engineId, 'astro-agronomy-engine');

  // 7. Runtime GovernanceRule + custom RuleEvaluator for Maritime weather safety (zero AEI code changes)
  const stormRule: GovernanceRule = {
    ruleId: 'maritime-storm-gate',
    name: 'Maritime Sea-State Safety Gate',
    category: 'maritime_safety',
    description: 'Blocks voyage plans when forecast sea state exceeds vessel safety rating.',
    severity: 'blocking',
    enabled: true,
    parameters: {
      evaluatorId: 'maritime_sea_state_eval',
      phases: ['pre', 'post'],
      maxPermittedSeaState: 4,
    },
    appliesToIntents: ['plot.*'],
  };

  const seaStateEvaluator: RuleEvaluator = (rule, context) => {
    const limit = Number(rule.parameters.maxPermittedSeaState ?? 4);
    if (context.phase === 'pre') {
      const forecast = Number(context.request.payload.forecastSeaState ?? 0);
      if (forecast > limit) {
        return {
          findings: [
            {
              findingId: `sea-${context.request.requestId}`,
              ruleId: rule.ruleId,
              severity: 'blocking',
              targetId: context.request.requestId,
              message: `Forecast sea state ${forecast} exceeds maximum permitted ${limit}.`,
            },
          ],
        };
      }
      return {};
    }

    // Post phase: annotate/modify high-sea-state recommendations or flag
    const filtered = context.recommendations.filter(
      (r) => Number(r.metadata?.maxSeaState ?? 0) <= limit
    );
    if (filtered.length < context.recommendations.length) {
      return {
        recommendations: filtered,
        modified: true,
        findings: [
          {
            findingId: `sea-filter-${context.request.requestId}`,
            ruleId: rule.ruleId,
            severity: 'warning',
            message: 'Filtered legs exceeding vessel sea-state limit.',
          },
        ],
      };
    }
    return {};
  };

  aei.governance.policyEngine.registerEvaluator('maritime_sea_state_eval', seaStateEvaluator);
  aei.governance.policyEngine.registerRule(stormRule, 'maritime_sea_state_eval');

  // Calm voyage succeeds and filters rough exposed strait in post-phase (MODIFY)
  const calmVoyage = await aei.process({
    requestId: 'req-voyage-calm',
    correlationId: 'corr-voyage-calm',
    learnerId: 'sailor-coastal',
    intent: { action: 'plot.voyage', domains: ['maritime'], goal: 'Coastal hop' },
    payload: { forecastSeaState: 2 },
    timestamp: '2026-12-05T11:08:00.000Z',
  });
  assert.equal(calmVoyage.status, 'ok');
  assert.equal(calmVoyage.governanceVerdict?.decision, GOVERNANCE_DECISIONS.MODIFY);
  assert.ok(
    calmVoyage.recommendations.every((r) => r.recommendationId !== 'mrec-nav-exposed-strait')
  );

  // Storm voyage is blocked in pre-phase (DENY -> status: 'blocked') and audited
  const stormVoyage = await aei.process({
    requestId: 'req-voyage-storm',
    correlationId: 'corr-voyage-storm',
    learnerId: 'sailor-coastal',
    intent: { action: 'plot.voyage', domains: ['maritime'], goal: 'Storm crossing' },
    payload: { forecastSeaState: 7 },
    timestamp: '2026-12-05T11:09:00.000Z',
  });
  assert.equal(stormVoyage.status, 'blocked');
  assert.equal(stormVoyage.governanceVerdict?.decision, GOVERNANCE_DECISIONS.DENY);
  assert.equal(stormVoyage.auditEntries?.[0].outcome, 'denied');
});

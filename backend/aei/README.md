# Nexora AEI — Adaptive Educational Intelligence

Nexora AEI (`backend/aei/`) is a modular, learner-adaptive intelligence architecture designed to continuously personalize educational guidance, skill diagnostics, and pathway recommendations without hardcoded rules or static taxonomy lock-in.

## Adaptive Design Principles

1. **No Hardcoding / Open Ontologies:** Learners, domains, intents, signals, and knowledge entities use open-ended tags, dynamic `WeightMap` distributions, and configurable rules instead of fixed switch-cases or static stream/career lists.
2. **Uncertainty-Aware Adaptation:** Profiles, matches, and recommendations explicitly track both `confidence` and `uncertainty` (`[0, 1]`), updating dynamically via `ContextDelta` and `FeedbackEvent` feedback loops.
3. **Explainability & Provenance:** Every engine output includes structured `ReasoningStep` traces, preference alignment breakdowns, and knowledge node citations.
4. **Pluggable Adapters & Engines:** Storage (`ContextPersistenceAdapter`), knowledge sources (`KnowledgeSourceAdapter`), and domain reasoning (`IntelligenceEngine`) are decoupled behind strict interfaces.
5. **Runtime Safety & Governance:** All execution is mediated by orchestrator policies, circuit breakers, permission scopes, governance rules, and immutable audit logs.

## The 6 Foundational Components

| # | Component | Responsibility |
|---|-----------|----------------|
| 1 | **Context Manager** | Maintains `LearnerProfile`, `DynamicPreferenceWeights`, `ConstraintSet`, ingests `LearningSignal` & `FeedbackEvent`, emits `ContextDelta` updates, and persists `StudentContextSnapshot` via `ContextPersistenceAdapter`. |
| 2 | **Knowledge Layer** | Manages open-ended `KnowledgeNode` and weighted `KnowledgeEdge` graphs, executes multi-factor `KnowledgeQuery` lookups, and integrates external sources via `KnowledgeSourceAdapter`. |
| 3 | **Intelligence Engines** | Pluggable domain/reasoning modules implementing `IntelligenceEngine`: dynamically scoring applicability via `assessRelevance(request, context)` (`0..1`) and producing `EngineResult` recommendations and deltas. |
| 4 | **Orchestrator** | Builds `ExecutionPlan`s from engine relevance and `OrchestratorPolicy`, enforces timeouts, concurrency, and `CircuitState` circuit breaking, records `ExecutionTraceEntry` traces, and synthesizes `AEIResponse`. |
| 5 | **Intelligence Interface** | Defines the shared contracts (`types.ts`), envelope validation & capability negotiation (`protocol.ts`), and typed async pub/sub event bus (`event-bus.ts`) under [intelligence-interface/](file:///C:/Users/user/.gemini/antigravity/worktrees/aa25f3ee-5e96-4751-b212-0e9db0753e05/swarm-interface-arch-95f401a6/backend/aei/intelligence-interface/index.ts). |
| 6 | **Evaluation & Governance** | Enforces `PermissionScope` and dynamic `GovernanceRule` checks, issues `GovernanceVerdict` decisions, records `AuditLogEntry` trails, and computes `QualityMetrics`. |

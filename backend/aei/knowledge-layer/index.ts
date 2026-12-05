/**
 * Nexora AEI — Knowledge Layer Barrel Exports
 */

export { AdaptiveKnowledgeGraph } from './graph-store.ts';
export type {
  AdaptiveKnowledgeGraphOptions,
  CustomConstraintEvaluator,
  FindPathsOptions,
  KnowledgePath,
  KnowledgeScoringWeights,
  ReinforceKnowledgeOptions,
  ReinforcementReport,
} from './graph-store.ts';

export { KnowledgeLayer } from './federated-layer.ts';
export type {
  KnowledgeLayerOptions,
  PathfindingKnowledgeAdapter,
  ReinforceableKnowledgeAdapter,
} from './federated-layer.ts';

export {
  exportGraphSnapshot,
  importGraphSnapshot,
  ingestRecords,
  KNOWLEDGE_SNAPSHOT_SCHEMA_VERSION,
  mapRecordsToEdges,
  mapRecordsToNodes,
} from './snapshot-loader.ts';
export type {
  DerivedEdgeConfig,
  EdgeMappingConfig,
  FieldAccessor,
  ImportSnapshotOptions,
  ImportSnapshotResult,
  IngestRecordsConfig,
  IngestRecordsResult,
  KnowledgeGraphSnapshot,
  NodeMappingConfig,
} from './snapshot-loader.ts';

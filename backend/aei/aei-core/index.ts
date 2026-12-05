/**
 * Nexora AEI — AEI Core Barrel Exports
 */

export { personalizeRecommendations } from './personalizer.ts';
export type {
  PersonalizationOptions,
  PersonalizationResult,
  PersonalizedRecommendationDetail,
  PersonalizerWeights,
} from './personalizer.ts';

export {
  AEI_CORE_EVENT_TOPICS,
  AEICore,
  createAEI,
} from './aei-core.ts';
export type {
  AEICoreOptions,
  AEICoreResponse,
  AEIDiagnostics,
  FeedbackLoopResult,
  ProcessRequestOptions,
  RecordFeedbackOptions,
} from './aei-core.ts';

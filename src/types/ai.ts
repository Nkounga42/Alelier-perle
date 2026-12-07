import { ProjectState, ShapeKind, WeavingType } from './studio';

export type AiProviderId = 'claude' | 'gemini' | 'openrouter';

export interface AiProviderMeta {
  id: AiProviderId;
  name: string;
  shortName: string;
  description: string;
  keyPlaceholder: string;
  docsHint: string;
  docsUrl: string;
  defaultModel: string;
  suggestedModels: Array<{ id: string; label: string }>;
}

export interface AiSettings {
  activeProvider: AiProviderId;
  keys: Record<AiProviderId, string>;
  models: Record<AiProviderId, string>;
}

export interface AiBeadLegendEntry {
  shape?: ShapeKind;
  color: string;
  cellScale?: number;
  rotation?: number;
  opacity?: number;
  name?: string;
}

export interface AiExplicitBeadSpec {
  col: number;
  row: number;
  colSpan?: number;
  rowSpan?: number;
  shape?: ShapeKind;
  color: string;
  cellScale?: number;
  rotation?: number;
  opacity?: number;
  name?: string;
}

export interface AiRawDesignPayload {
  projectName?: string;
  templateId?: string;
  gridCols?: number;
  gridRows?: number;
  weavingType?: WeavingType;
  backgroundColor?: string;
  showGrid?: boolean;
  showThreads?: boolean;
  legend?: Record<string, AiBeadLegendEntry | null>;
  patternRows?: string[];
  beads?: AiExplicitBeadSpec[];
}

export interface AiRawResponsePayload {
  message: string;
  design?: AiRawDesignPayload | null;
}

export interface CompiledAiDesign {
  projectName: string;
  state: ProjectState;
  beadCount: number;
  distinctColors: string[];
  distinctShapes: ShapeKind[];
  skippedOutOfMaskCount: number;
  skippedOverlapCount: number;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  provider?: AiProviderId;
  model?: string;
  design?: CompiledAiDesign | null;
  error?: string;
}

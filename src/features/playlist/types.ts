export interface PlaylistGenerationParams {
  model: string;
  temperature: number;
  maxTokens?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
}

export interface GeneratedSong {
  title: string;
  artist: string;
  genre?: string;
  year?: number;
  mood?: string;
  reason?: string;
}

export interface PlaylistGenerationResult {
  songs: GeneratedSong[];
  playlistName: string;
  description: string;
  totalSongs: number;
  genres: string[];
  moods: string[];
  modelUsed: string;
  parameters: PlaylistGenerationParams;
}

//
export interface PlaylistGenerationRequest {
  prompt: string;
  songCount: number;
  includeReasons: boolean;
  focusOnDeepCuts: boolean;
  parameters: PlaylistGenerationParams;
}

export interface PromptAnalysis {
  themes: string[];
  genres: string[];
  moods: string[];
  eras: string[];
  artists: string[];
  complexity: number; // 0-1 scale
  creativity: number; // 0-1 scale
  specificity: number; // 0-1 scale
  deepCutsPotential: number; // 0-1 scale
}

export interface PlaylistVariation {
  variation: number;
  songs: GeneratedSong[];
  playlistName: string;
  description: string;
  totalSongs: number;
  genres: string[];
  moods: string[];
  modelUsed: string;
  parameters: PlaylistGenerationParams;
}

export interface ModelInfo {
  id: string;
  name: string;
  description: string;
  maxTokens: number;
  costPer1kTokens: number;
  capabilities: string[];
}

export const AVAILABLE_MODELS: ModelInfo[] = [
  {
    id: "gpt-4o",
    name: "GPT-4o",
    description: "Most capable model, best for complex creative tasks",
    maxTokens: 128000,
    costPer1kTokens: 0.005,
    capabilities: ["high-creativity", "complex-reasoning", "multi-modal"],
  },
  {
    id: "gpt-4o-mini",
    name: "GPT-4o Mini",
    description: "Fast and efficient, good for most playlist generation",
    maxTokens: 128000,
    costPer1kTokens: 0.00015,
    capabilities: ["fast", "efficient", "good-quality"],
  },
  {
    id: "gpt-3.5-turbo",
    name: "GPT-3.5 Turbo",
    description: "Fast and cost-effective for simple requests",
    maxTokens: 16385,
    costPer1kTokens: 0.0005,
    capabilities: ["fast", "cost-effective", "basic-creativity"],
  },
  {
    id: "claude-3-5-sonnet",
    name: "Claude 3.5 Sonnet",
    description: "Excellent for creative and analytical tasks",
    maxTokens: 200000,
    costPer1kTokens: 0.003,
    capabilities: ["high-creativity", "analytical", "long-context"],
  },
  {
    id: "claude-3-haiku",
    name: "Claude 3 Haiku",
    description: "Fast and lightweight for quick generations",
    maxTokens: 200000,
    costPer1kTokens: 0.00025,
    capabilities: ["fast", "lightweight", "good-quality"],
  },
];

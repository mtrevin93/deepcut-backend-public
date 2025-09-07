import { openai } from "@ai-sdk/openai";
import { generateObject } from "ai";
import { z } from "zod";
import {
  PlaylistGenerationParams,
  GeneratedSong,
  PlaylistGenerationResult,
} from "./tools.js";
import { secrets } from "../../config.js";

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

export class PlaylistGenerationService {
  constructor() {
    const apiKey = secrets.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OpenAI API key not configured");
    }
  }

  // Zod schemas for structured generation - optimized for speed
  private playlistSchema = z.object({
    playlistName: z.string(),
    description: z.string(),
    songs: z.array(
      z.object({
        title: z.string(),
        artist: z.string(),
      })
    ),
  });

  private analysisSchema = z.object({
    themes: z.array(z.string()),
    genres: z.array(z.string()),
    moods: z.array(z.string()),
    eras: z.array(z.string()),
    artists: z.array(z.string()),
    complexity: z.number().min(0).max(1),
    creativity: z.number().min(0).max(1),
    specificity: z.number().min(0).max(1),
    deepCutsPotential: z.number().min(0).max(1),
  });

  async generatePlaylist(
    request: PlaylistGenerationRequest
  ): Promise<PlaylistGenerationResult> {
    const { prompt, songCount, includeReasons, focusOnDeepCuts, parameters } =
      request;

    // Create the system prompt based on the request parameters
    const systemPrompt = this.createSystemPrompt(
      focusOnDeepCuts,
      includeReasons
    );

    // Create the user prompt with specific instructions
    const userPrompt = this.createUserPrompt(prompt, songCount, includeReasons);

    console.log(`🤖 Generating playlist with gpt-4o`);

    try {
      const result = await generateObject({
        model: openai("gpt-4o"),
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        schema: this.playlistSchema,
      });

      const songs: GeneratedSong[] = result.object.songs.map((song: any) => ({
        title: song.title || "Unknown Title",
        artist: song.artist || "Unknown Artist",
      }));

      return {
        songs,
        playlistName: result.object.playlistName || "Generated Playlist",
        description: result.object.description || "A curated playlist",
        totalSongs: songs.length,
        genres: [],
        moods: [],
        modelUsed: "gpt-4o",
        parameters: {} as PlaylistGenerationParams,
      };
    } catch (error) {
      console.error("❌ OpenAI API error:", error);
      throw new Error(
        `Failed to generate playlist: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  async analyzePrompt(prompt: string): Promise<PromptAnalysis> {
    const analysisPrompt = `
Analyze this playlist request and extract key information:

"${prompt}"

Please provide a JSON response with the following structure:
{
  "themes": ["array of main themes"],
  "genres": ["array of music genres mentioned or implied"],
  "moods": ["array of emotional moods or atmospheres"],
  "eras": ["array of time periods mentioned"],
  "artists": ["array of specific artists mentioned"],
  "complexity": 0.0-1.0, // How complex/detailed the request is
  "creativity": 0.0-1.0, // How much creative interpretation is needed
  "specificity": 0.0-1.0, // How specific vs vague the request is
  "deepCutsPotential": 0.0-1.0 // How well suited for deep cuts/underground music
}

Focus on extracting implicit information. For example, "cyberpunk vibes" implies electronic, synthwave, dark, futuristic themes.
`;

    try {
      const result = await generateObject({
        model: openai("gpt-4o"),
        messages: [
          {
            role: "system",
            content:
              "You are a music analysis expert. Provide only valid JSON responses.",
          },
          { role: "user", content: analysisPrompt },
        ],
        schema: this.analysisSchema,
      });

      return result.object as PromptAnalysis;
    } catch (error) {
      console.error("❌ Failed to analyze prompt:", error);
      // Return default analysis if parsing fails
      return {
        themes: ["music"],
        genres: ["various"],
        moods: ["mixed"],
        eras: [],
        artists: [],
        complexity: 0.5,
        creativity: 0.7,
        specificity: 0.5,
        deepCutsPotential: 0.8,
      };
    }
  }

  private createSystemPrompt(
    focusOnDeepCuts: boolean,
    includeReasons: boolean
  ): string {
    let prompt = `You are a music curator creating unique playlists. Focus on quality tracks that go beyond mainstream recommendations.`;

    if (focusOnDeepCuts) {
      prompt += ` Prioritize lesser-known tracks, B-sides, and underground artists.`;
    }

    prompt += `

Return valid JSON:
{
  "playlistName": "Creative playlist name",
  "description": "Brief theme description", 
  "songs": [{"title": "Song Title", "artist": "Artist Name"}]
}`;

    return prompt;
  }

  private createUserPrompt(
    prompt: string,
    songCount: number,
    includeReasons: boolean
  ): string {
    return `Create a ${songCount}-song playlist for: "${prompt}"

Requirements:
- Generate exactly ${songCount} songs
- Focus on creative, unique selections
- Include mix of deep cuts and lesser-known artists
- Good flow and variety within theme

Make this playlist special and memorable.`;
  }

  private parsePlaylistResponse(
    response: string,
    parameters: PlaylistGenerationParams
  ): PlaylistGenerationResult {
    try {
      console.log("Raw response:", response.substring(0, 200) + "...");

      // Since we're using response_format: { type: "json_object" }, the response should be valid JSON
      const parsed = JSON.parse(response);

      // Validate and format the response
      const songs: GeneratedSong[] =
        parsed.songs?.map((song: any) => ({
          title: song.title || "Unknown Title",
          artist: song.artist || "Unknown Artist",
        })) || [];

      return {
        songs,
        playlistName: parsed.playlistName || "Generated Playlist",
        description: parsed.description || "A curated playlist",
        totalSongs: songs.length,
        genres: [],
        moods: [],
        modelUsed: parameters.model,
        parameters,
      };
    } catch (error) {
      console.error("❌ Failed to parse playlist response:", error);
      console.error("❌ Raw response:", response.substring(0, 500) + "...");

      // Fallback: try to extract songs from text format
      const fallbackSongs = this.parseFallbackResponse(response);
      console.log("🔄 Fallback extracted songs:", fallbackSongs.length);

      return {
        songs: fallbackSongs,
        playlistName: "Generated Playlist",
        description: "A curated playlist based on your request",
        totalSongs: fallbackSongs.length,
        genres: [],
        moods: [],
        modelUsed: parameters.model,
        parameters,
      };
    }
  }

  private parseFallbackResponse(response: string): GeneratedSong[] {
    const songs: GeneratedSong[] = [];

    // Try to extract song information from the malformed response
    // Look for patterns that might contain song data
    const lines = response.split("\n");

    for (const line of lines) {
      // Look for patterns like "1. Song Title - Artist" or "Song Title by Artist"
      const match = line.match(/(\d+\.\s*)?(.+?)\s*[-–—]\s*(.+)/);
      if (match) {
        const title = match[2].trim().replace(/^["']|["']$/g, ""); // Remove quotes
        const artist = match[3].trim().replace(/^["']|["']$/g, ""); // Remove quotes

        if (title && artist && title !== artist) {
          songs.push({ title, artist });
        }
      } else {
        // Try "by" pattern
        const byMatch = line.match(/(.+?)\s+by\s+(.+)/);
        if (byMatch) {
          const title = byMatch[1].trim().replace(/^["']|["']$/g, "");
          const artist = byMatch[2].trim().replace(/^["']|["']$/g, "");

          if (title && artist && title !== artist) {
            songs.push({ title, artist });
          }
        }
      }
    }

    // If we still don't have songs, try to extract from the malformed JSON-like structure
    if (songs.length === 0) {
      // Look for title/artist patterns in the response
      const titleMatches = response.match(/"title":\s*"([^"]+)"/g);
      const artistMatches = response.match(/"artist":\s*"([^"]+)"/g);

      if (titleMatches && artistMatches) {
        for (
          let i = 0;
          i < Math.min(titleMatches.length, artistMatches.length);
          i++
        ) {
          const title = titleMatches[i].match(/"title":\s*"([^"]+)"/)?.[1];
          const artist = artistMatches[i].match(/"artist":\s*"([^"]+)"/)?.[1];

          if (title && artist) {
            songs.push({ title, artist });
          }
        }
      }
    }

    return songs;
  }
}

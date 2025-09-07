import { tool } from "ai";
import { z } from "zod";
import { SpotifyPlaylistService } from "../../services/spotifyPlaylistService.js";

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

export function createPlaylistGenerationTools(
  spotify: any,
  userToken?: string
) {
  return {
    generatePlaylistSongs: tool({
      description:
        "Generate a curated playlist and create it on Spotify. This tool creates creative, unique song suggestions that go beyond mainstream recommendations, then searches Spotify for each song and creates an actual Spotify playlist. It pays attention to tone, specific artist requests, and creates diverse playlists that users won't find on mainstream apps.",
      inputSchema: z.object({
        prompt: z
          .string()
          .describe(
            "The user's prompt describing the desired playlist (e.g., 'dark cyberpunk vibes with synthwave', 'chill indie for rainy days', 'aggressive punk for working out')"
          ),
        songCount: z
          .number()
          .min(5)
          .max(50)
          .default(15)
          .describe("Number of songs to generate"),
        includeReasons: z
          .boolean()
          .default(true)
          .describe("Whether to include reasoning for each song choice"),
        focusOnDeepCuts: z
          .boolean()
          .default(true)
          .describe("Whether to focus on lesser-known tracks and artists"),
        createSpotifyPlaylist: z
          .boolean()
          .default(true)
          .describe("Whether to create an actual Spotify playlist"),
      }),
      execute: async ({
        prompt,
        songCount = 15,
        includeReasons = true,
        focusOnDeepCuts = true,
        createSpotifyPlaylist = true,
      }) => {
        try {
          // Import the playlist generation service
          const { PlaylistGenerationService } = await import("./services.js");
          const playlistService = new PlaylistGenerationService();

          console.log(`🎵 Generating playlist with prompt: "${prompt}"`);
          console.log(`🤖 Model: gpt-4o`);

          // Step 1: Generate the playlist with AI
          const result = await playlistService.generatePlaylist({
            prompt,
            songCount,
            includeReasons,
            focusOnDeepCuts,
            parameters: {} as PlaylistGenerationParams,
          });

          console.log(
            `✅ Generated ${result.songs.length} songs for playlist: "${result.playlistName}"`
          );

          // Step 2: Create Spotify playlist using consolidated service
          if (createSpotifyPlaylist && userToken && spotify) {
            console.log(
              `🎵 Creating Spotify playlist: "${result.playlistName}"`
            );

            const playlistService = new SpotifyPlaylistService(spotify);
            const playlistResult =
              await playlistService.searchAndCreatePlaylist(
                userToken,
                result.playlistName,
                result.songs,
                {
                  description:
                    result.description || `AI-generated playlist: ${prompt}`,
                  isPublic: true,
                  generateCoverArt: false,
                }
              );

            if (playlistResult.success && playlistResult.playlist) {
              return {
                message: `Created "${result.playlistName}" on Spotify with ${
                  playlistResult.playlist.tracks_added
                } tracks! ${
                  playlistResult.notFoundSongs.length > 0
                    ? `(${playlistResult.notFoundSongs.length} songs not found on Spotify)`
                    : ""
                }`,
                playlist: playlistResult.playlist,
                songs: playlistResult.tracks,
                notFoundSongs: playlistResult.notFoundSongs,
                modelUsed: result.modelUsed,
                parameters: result.parameters,
                success: true,
              };
            } else {
              return {
                message: `Generated playlist but couldn't find any songs on Spotify. Try a different prompt or check if the songs exist.`,
                playlist: {
                  name: result.playlistName,
                  description: result.description,
                  totalSongs: result.totalSongs,
                  genres: result.genres,
                  moods: result.moods,
                },
                songs: result.songs,
                notFoundSongs: result.songs,
                modelUsed: result.modelUsed,
                parameters: result.parameters,
                success: false,
              };
            }
          } else {
            // Return just the generated songs without creating Spotify playlist
            return {
              message: `Generated "${result.playlistName}" with ${result.totalSongs} carefully curated songs!`,
              playlist: {
                name: result.playlistName,
                description: result.description,
                totalSongs: result.totalSongs,
                genres: result.genres,
                moods: result.moods,
              },
              songs: result.songs,
              modelUsed: result.modelUsed,
              parameters: result.parameters,
              success: true,
            };
          }
        } catch (error) {
          console.error("❌ Failed to generate playlist:", error);
          return {
            error: `Failed to generate playlist: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
            success: false,
          };
        }
      },
    }),

    generatePlaylistVariations: tool({
      description:
        "Generate multiple variations of a playlist based on the same prompt with different creative approaches. Useful when users want to explore different interpretations of their request.",
      inputSchema: z.object({
        prompt: z
          .string()
          .describe("The user's prompt describing the desired playlist"),
        variations: z
          .number()
          .min(2)
          .max(5)
          .default(3)
          .describe("Number of variations to generate"),
        songCount: z
          .number()
          .min(5)
          .max(30)
          .default(12)
          .describe("Number of songs per variation"),
      }),
      execute: async ({ prompt, variations = 3, songCount = 12 }) => {
        try {
          const { PlaylistGenerationService } = await import("./services.js");
          const playlistService = new PlaylistGenerationService();

          const variationPrompts = [
            `${prompt} - focus on underground and experimental artists`,
            `${prompt} - emphasize classic and timeless tracks`,
            `${prompt} - include international and world music influences`,
            `${prompt} - highlight emerging and up-and-coming artists`,
            `${prompt} - blend multiple genres and create unique fusions`,
          ];

          const results: Array<
            PlaylistGenerationResult & { variation: number }
          > = [];
          for (let i = 0; i < variations; i++) {
            const variationPrompt = variationPrompts[i] || prompt;

            const result = await playlistService.generatePlaylist({
              prompt: variationPrompt,
              songCount,
              includeReasons: true,
              focusOnDeepCuts: true,
              parameters: {} as PlaylistGenerationParams,
            });

            results.push({
              variation: i + 1,
              ...result,
            });
          }

          return {
            message: `🎵 Generated ${variations} unique variations of your playlist!`,
            variations: results,
            originalPrompt: prompt,
            success: true,
          };
        } catch (error) {
          console.error("❌ Failed to generate playlist variations:", error);
          return {
            error: `Failed to generate playlist variations: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
            success: false,
          };
        }
      },
    }),

    analyzePlaylistPrompt: tool({
      description:
        "Analyze a user's playlist prompt to extract key themes, genres, moods, and suggest optimal generation parameters.",
      inputSchema: z.object({
        prompt: z.string().describe("The user's playlist prompt to analyze"),
      }),
      execute: async ({ prompt }) => {
        try {
          const { PlaylistGenerationService } = await import("./services.js");
          const playlistService = new PlaylistGenerationService();

          const analysis = await playlistService.analyzePrompt(prompt);

          return {
            message: `🔍 Analyzed your playlist prompt and extracted key themes!`,
            analysis,
            suggestions: {
              recommendedModel:
                analysis.complexity > 0.7 ? "gpt-4o" : "gpt-4o-mini",
              recommendedTemperature: analysis.creativity > 0.7 ? 0.9 : 0.7,
              recommendedSongCount: analysis.specificity > 0.8 ? 20 : 15,
            },
            success: true,
          };
        } catch (error) {
          console.error("❌ Failed to analyze prompt:", error);
          return {
            error: `Failed to analyze prompt: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
            success: false,
          };
        }
      },
    }),
  };
}

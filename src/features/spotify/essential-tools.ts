import { tool } from "ai";
import { z } from "zod";
import { SpotifyService } from "./services.js";
import { SpotifyPlaylistService } from "../../services/spotifyPlaylistService.js";

// Helper function to convert old popularity level strings to numbers
function popularityLevelToNumber(popularityLevel: string): number {
  switch (popularityLevel) {
    case "unknown":
      return 20;
    case "small":
      return 40;
    case "upcoming":
      return 60;
    case "well-known":
      return 80;
    case "any":
      return 100;
    default:
      return 45; // Default moderate level
  }
}

// Helper function to filter tracks by popularity level
function filterByPopularity(
  tracks: any[],
  maxPopularity: number,
  limit: number
): any[] {
  // Filter tracks by maximum popularity score (0-100)
  const filteredTracks = tracks.filter(
    (track) => track.popularity >= 0 && track.popularity <= maxPopularity
  );

  console.log(
    `🎯 Filtered ${tracks.length} tracks to ${filteredTracks.length} tracks with max popularity: ${maxPopularity}`
  );

  // If we don't have enough tracks, expand the range slightly
  if (filteredTracks.length < limit && maxPopularity < 90) {
    const expandedTracks = tracks.filter(
      (track) => track.popularity >= 0 && track.popularity <= maxPopularity + 15
    );

    if (expandedTracks.length > filteredTracks.length) {
      console.log(
        `🔄 Expanded search to max popularity: ${maxPopularity + 15}`
      );
      return expandedTracks
        .sort((a, b) => a.popularity - b.popularity) // Sort by popularity ascending
        .slice(0, limit);
    }
  }

  // Sort by popularity ascending (lower popularity = more obscure = better for deep cuts)
  filteredTracks.sort((a, b) => a.popularity - b.popularity);

  return filteredTracks.slice(0, limit);
}

// Simplified AI-driven music discovery with optimized search
async function discoverMusicWithAI(
  userPrompt: string,
  playlistName: string,
  spotify: any,
  userToken: string,
  openaiApiKey: string
): Promise<{ tracks: any[]; searchQuery: string }> {
  try {
    // Import Music Intelligence service
    const { MusicIntelligenceService } = await import(
      "../../services/musicIntelligence.js"
    );
    const musicAI = new MusicIntelligenceService();

    console.log("🎯 Using AI-optimized direct search...");

    // Step 1: AI creates the perfect search query
    const optimizedQuery = await musicAI.generateOptimizedSearchPrompt(
      userPrompt
    );

    // Step 2: Search with the optimized query to get lots of tracks
    console.log(`🔍 Searching with optimized query: "${optimizedQuery}"`);
    const results = await spotify.searchTracks(optimizedQuery, 50); // Get 50 tracks

    if (!results.tracks?.items || results.tracks.items.length === 0) {
      throw new Error("No tracks found with optimized search");
    }

    const tracks = results.tracks.items;
    console.log(`🎵 Found ${tracks.length} tracks with direct search`);

    // Log each track found
    console.log(`📋 Tracks found from search "${optimizedQuery}":`);
    tracks.slice(0, 10).forEach((track: any, index: number) => {
      console.log(
        `  ${index + 1}. "${track.name}" by ${
          track.artists?.[0]?.name
        } (popularity: ${track.popularity})`
      );
    });
    if (tracks.length > 10) {
      console.log(`  ... and ${tracks.length - 10} more tracks`);
    }

    // Step 3: Validate tracks with AI to filter out mismatched genres
    const validatedTracks = await musicAI.validateTracksMatch(
      tracks,
      userPrompt
    );
    console.log(`🎯 After validation: ${validatedTracks.length} tracks remain`);

    // Log remaining tracks after validation
    console.log(`✅ Tracks that passed validation:`);
    validatedTracks.slice(0, 10).forEach((track: any, index: number) => {
      console.log(
        `  ${index + 1}. "${track.name}" by ${
          track.artists?.[0]?.name
        } (popularity: ${track.popularity})`
      );
    });
    if (validatedTracks.length > 10) {
      console.log(`  ... and ${validatedTracks.length - 10} more tracks`);
    }

    return { tracks: validatedTracks, searchQuery: optimizedQuery };
  } catch (error) {
    console.error("❌ AI music discovery failed:", error);

    // Simple fallback - try a few basic searches
    const fallbackTracks: any[] = [];
    const fallbackQueries = [
      userPrompt,
      playlistName,
      "reggaeton", // Since the example was Bad Bunny inspired
      "latin trap",
    ];

    for (const query of fallbackQueries) {
      try {
        console.log(`🔄 Fallback searching: "${query}"`);
        const results = await spotify.searchTracks(query, 15);
        if (results.tracks?.items) {
          console.log(
            `  Found ${results.tracks.items.length} tracks for "${query}"`
          );
          fallbackTracks.push(...results.tracks.items);
        }
      } catch (searchError) {
        console.error(`❌ Fallback search failed for "${query}":`, searchError);
      }
    }

    // Remove duplicates and limit results
    const uniqueTracks = fallbackTracks.filter(
      (track, index, self) => index === self.findIndex((t) => t.id === track.id)
    );

    console.log(`🔄 Fallback found ${uniqueTracks.length} unique tracks`);

    // Try to validate fallback tracks if we have the AI service
    try {
      const { MusicIntelligenceService } = await import(
        "../../services/musicIntelligence.js"
      );
      const musicAI = new MusicIntelligenceService();
      const validatedFallbackTracks = await musicAI.validateTracksMatch(
        uniqueTracks,
        userPrompt
      );

      console.log(
        `🎯 Fallback validation: ${validatedFallbackTracks.length} tracks remain`
      );

      return {
        tracks: validatedFallbackTracks,
        searchQuery: "fallback search",
      };
    } catch (validationError) {
      console.error("❌ Fallback validation failed:", validationError);
      return { tracks: uniqueTracks, searchQuery: "fallback search" };
    }
  }
}

export function createSpotifyUserTools(
  spotify: SpotifyService,
  userToken: string
) {
  return {
    createDeepCutsPlaylist: tool({
      description:
        "Create a complete Spotify playlist with AI-generated cover art. This is the PRIMARY tool for playlist creation. It automatically generates a creative playlist name, finds deep cuts and lesser-known tracks, creates the playlist on Spotify, adds all tracks, and generates custom cover art. Use this for ANY playlist request - it handles everything in one action.",
      inputSchema: z.object({
        userPrompt: z
          .string()
          .describe(
            "The user's request for a playlist (e.g., 'cyberpunk vibes', 'chill indie for rainy days', 'aggressive punk for working out', 'beatles deep cuts')"
          ),
        playlistName: z
          .string()
          .optional()
          .describe(
            "Optional custom playlist name. If not provided, AI will generate a creative name automatically."
          ),
        description: z
          .string()
          .optional()
          .describe("Optional playlist description"),
        isPublic: z
          .boolean()
          .default(true)
          .describe("Whether the playlist should be public"),
        popularityLevel: z
          .enum(["unknown", "small", "upcoming", "well-known", "any"])
          .default("small")
          .describe("Target popularity level for tracks"),
      }),
      execute: async ({
        userPrompt,
        playlistName,
        description,
        isPublic = true,
        popularityLevel = "small", // Default to deep cuts
      }) => {
        console.log(
          `🎵 Creating deep cuts playlist: "${playlistName || "AI Generated"}"`
        );
        console.log(`🎯 User prompt: "${userPrompt}"`);

        try {
          // Step 1: Use AI + Spotify for intelligent music discovery
          const { secrets } = await import("../../config.js");
          const openaiApiKey = secrets.OPENAI_API_KEY;
          if (!openaiApiKey) {
            throw new Error("OpenAI API key not configured");
          }

          // Step 1: Extract keywords first (for both discovery and filtering)
          const { MusicIntelligenceService } = await import(
            "../../services/musicIntelligence.js"
          );
          const musicAI = new MusicIntelligenceService();

          const keywords = await musicAI.extractMusicKeywords(
            userPrompt,
            playlistName || ""
          );
          console.log(
            `🎵 AI determined max popularity: ${keywords.maxPopularity}`
          );
          console.log(
            `🔍 Full keywords object:`,
            JSON.stringify(keywords, null, 2)
          );

          const discoveryResult = await discoverMusicWithAI(
            userPrompt,
            playlistName || "Deep Cuts Playlist",
            spotify,
            userToken,
            openaiApiKey
          );
          const allTracks = discoveryResult.tracks;
          const optimizedQuery = discoveryResult.searchQuery;
          console.log(
            `🎵 Discovered ${allTracks.length} tracks using AI + Spotify`
          );

          // Always generate creative playlist name for uniqueness
          let finalPlaylistName: string;
          try {
            finalPlaylistName =
              playlistName ||
              (await musicAI.generatePlaylistName(keywords, userPrompt));
          } catch (nameError) {
            console.error("❌ Failed to generate playlist name:", nameError);
            finalPlaylistName = `Deep Cuts: ${userPrompt}`;
          }

          console.log(`🎵 Final playlist name: "${finalPlaylistName}"`);

          // Filter tracks by popularity level
          const maxPopularity = popularityLevelToNumber(popularityLevel);
          const filteredTracks = filterByPopularity(
            allTracks,
            maxPopularity,
            15
          );

          console.log(
            `🎯 Filtered to ${filteredTracks.length} tracks with max popularity: ${maxPopularity}`
          );

          if (filteredTracks.length === 0) {
            throw new Error(
              `No tracks found for "${userPrompt}" with popularity level "${popularityLevel}". Try a different prompt or popularity level.`
            );
          }

          // Step 2: Create Spotify playlist using consolidated service
          console.log(`🎵 Creating Spotify playlist: "${finalPlaylistName}"`);

          const playlistService = new SpotifyPlaylistService(spotify);
          const playlistResult = await playlistService.createPlaylistWithTracks(
            userToken,
            {
              name: finalPlaylistName,
              description:
                description ||
                `AI-generated deep cuts playlist: ${userPrompt}. Discovered using advanced music intelligence.`,
              isPublic,
              tracks: filteredTracks,
              generateCoverArt: true,
              coverArtPrompt: `Create a vibrant, artistic cover for a music playlist called "${finalPlaylistName}". The playlist theme is: ${userPrompt}. Style: modern, colorful, music-themed, professional album cover design.`,
            }
          );

          if (!playlistResult.success) {
            throw new Error(
              playlistResult.error || "Failed to create playlist"
            );
          }

          // Step 3: Return comprehensive result
          return {
            message: `🎵 Created "${finalPlaylistName}" on Spotify with ${
              filteredTracks.length
            } deep cuts! ${
              playlistResult.playlist?.cover_art
                ? "Custom cover art included! "
                : ""
            }Discover amazing music you haven't heard before!`,
            playlist: playlistResult.playlist,
            tracks: playlistResult.tracks,
            discovery: {
              search_query: optimizedQuery,
              total_discovered: allTracks.length,
              filtered_count: filteredTracks.length,
              popularity_level: popularityLevel,
              max_popularity: maxPopularity,
            },
            success: true,
          };
        } catch (error) {
          console.error("❌ Deep cuts playlist creation failed:", error);
          return {
            error: `Failed to create playlist: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
            success: false,
          };
        }
      },
    }),
  };
}

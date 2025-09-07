import { tool } from "ai";
import { z } from "zod";
import { SpotifyService } from "./services.js";
import { imageService } from "../../services/imageGeneration.js";
import {
  formatTrack,
  formatArtist,
  formatPlaylist,
  formatDevice,
  formatPlaybackState,
  formatUserProfile,
  formatSavedTrack,
} from "./utils.js";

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
    validatedTracks.slice(0, 10).forEach((track, index) => {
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
      } catch (error) {
        console.error(`❌ Fallback search failed for "${query}":`, error);
      }
    }

    // Remove duplicates
    const uniqueTracks = fallbackTracks.filter(
      (track, index, self) => index === self.findIndex((t) => t.id === track.id)
    );

    console.log(`🔄 Fallback found ${uniqueTracks.length} tracks`);

    // Validate fallback tracks too
    if (uniqueTracks.length > 0) {
      const { MusicIntelligenceService } = await import(
        "../../services/musicIntelligence.js"
      );
      const musicAI = new MusicIntelligenceService();
      const validatedFallbackTracks = await musicAI.validateTracksMatch(
        uniqueTracks,
        userPrompt
      );
      console.log(
        `🎯 After fallback validation: ${validatedFallbackTracks.length} tracks remain`
      );
      return {
        tracks: validatedFallbackTracks,
        searchQuery: "fallback search",
      };
    }

    return { tracks: uniqueTracks, searchQuery: "fallback search" };
  }
}

// Helper function to generate diverse search queries
function generateSearchQueries(
  genres: string[],
  userPrompt: string,
  playlistName: string
): string[] {
  const queries: string[] = [];
  const text = `${userPrompt} ${playlistName}`.toLowerCase();

  // Generate genre-based queries
  for (const genre of genres) {
    queries.push(`genre:${genre}`);
    queries.push(`${genre} music`);
  }

  // Add mood/theme-based queries
  const moodKeywords = {
    dark: ["dark", "gothic", "moody", "noir"],
    chill: ["chill", "relaxing", "mellow", "calm"],
    upbeat: ["upbeat", "energetic", "happy", "positive"],
    melancholy: ["sad", "melancholy", "emotional", "introspective"],
    aggressive: ["aggressive", "intense", "hard", "heavy"],
    dreamy: ["dreamy", "ethereal", "atmospheric", "ambient"],
  };

  for (const [mood, keywords] of Object.entries(moodKeywords)) {
    if (keywords.some((keyword) => text.includes(keyword))) {
      queries.push(`${mood} music`);
      if (genres.length > 0) {
        queries.push(`${mood} ${genres[0]}`);
      }
    }
  }

  // Add era-based queries if detected
  const eras = ["80s", "90s", "2000s", "retro", "vintage", "classic"];
  for (const era of eras) {
    if (text.includes(era)) {
      queries.push(`${era} music`);
      if (genres.length > 0) {
        queries.push(`${era} ${genres[0]}`);
      }
    }
  }

  // Add specific theme queries
  if (text.includes("cyber") || text.includes("futur")) {
    queries.push("cyberpunk", "synthwave", "future bass");
  }
  if (text.includes("space") || text.includes("cosmic")) {
    queries.push("space music", "cosmic", "psychedelic");
  }
  if (text.includes("night") || text.includes("midnight")) {
    queries.push("night music", "nocturnal", "after dark");
  }

  // Remove duplicates and limit
  return Array.from(new Set(queries)).slice(0, 8);
}

export function createSpotifySearchTools(spotify: SpotifyService) {
  return {
    searchSpotifyTracks: tool({
      description:
        "Search for music tracks on Spotify by song name, artist, or keywords",
      inputSchema: z.object({
        query: z
          .string()
          .describe(
            "Search query for tracks (e.g., 'Bohemian Rhapsody Queen', 'upbeat pop songs')"
          ),
        limit: z
          .number()
          .optional()
          .describe("Number of results to return (default 5, max 10)"),
      }),
      execute: async ({ query, limit = 5 }) => {
        try {
          const results = await spotify.searchTracks(
            query,
            Math.min(limit, 10)
          );
          const tracks = results.tracks?.items.map(formatTrack) || [];
          return { tracks, total: results.tracks?.total || 0 };
        } catch (error) {
          return {
            error: `Spotify search failed: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    searchSpotifyArtists: tool({
      description: "Search for artists on Spotify by name or keywords",
      inputSchema: z.object({
        query: z
          .string()
          .describe(
            "Search query for artists (e.g., 'The Beatles', 'indie rock bands')"
          ),
        limit: z
          .number()
          .optional()
          .describe("Number of results to return (default 5, max 10)"),
      }),
      execute: async ({ query, limit = 5 }) => {
        try {
          const results = await spotify.searchArtists(
            query,
            Math.min(limit, 10)
          );
          const artists = results.artists?.items.map(formatArtist) || [];
          return { artists, total: results.artists?.total || 0 };
        } catch (error) {
          return {
            error: `Spotify artist search failed: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    getSpotifyTrack: tool({
      description:
        "Get detailed information about a specific Spotify track by ID",
      inputSchema: z.object({
        trackId: z.string().describe("Spotify track ID"),
      }),
      execute: async ({ trackId }) => {
        try {
          const track = await spotify.getTrack(trackId);
          return {
            name: track.name,
            artist: track.artists.map((a) => a.name).join(", "),
            album: track.album.name,
            release_date: track.album.release_date,
            duration: `${Math.floor(track.duration_ms / 60000)}:${String(
              Math.floor((track.duration_ms % 60000) / 1000)
            ).padStart(2, "0")}`,
            popularity: track.popularity,
            preview_url: track.preview_url,
            spotify_url: track.external_urls.spotify,
            explicit: track.explicit,
          };
        } catch (error) {
          return {
            error: `Failed to get track info: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    // Advanced search tools
    searchSpotifyAlbums: tool({
      description: "Search for albums on Spotify by name, artist, or keywords",
      inputSchema: z.object({
        query: z
          .string()
          .describe(
            "Search query for albums (e.g., 'Abbey Road Beatles', 'indie rock albums')"
          ),
        limit: z
          .number()
          .optional()
          .describe("Number of results to return (default 5, max 10)"),
      }),
      execute: async ({ query, limit = 5 }) => {
        try {
          const results = await spotify.searchAlbums(
            query,
            Math.min(limit, 10)
          );
          const albums = results.albums?.items.map((album: any) => ({
            name: album.name,
            artist: album.artists.map((a: any) => a.name).join(", "),
            release_date: album.release_date,
            total_tracks: album.total_tracks,
            popularity: album.popularity,
            spotify_url: album.external_urls.spotify,
            id: album.id,
            images: album.images,
          }));
          return { albums, total: results.albums?.total || 0 };
        } catch (error) {
          return {
            error: `Spotify album search failed: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    searchSpotifyPlaylists: tool({
      description: "Search for playlists on Spotify by name or keywords",
      inputSchema: z.object({
        query: z
          .string()
          .describe(
            "Search query for playlists (e.g., 'workout music', 'chill vibes')"
          ),
        limit: z
          .number()
          .optional()
          .describe("Number of results to return (default 5, max 10)"),
      }),
      execute: async ({ query, limit = 5 }) => {
        try {
          const results = await spotify.searchPlaylists(
            query,
            Math.min(limit, 10)
          );
          const playlists = results.playlists?.items.map((playlist: any) => ({
            name: playlist.name,
            description: playlist.description,
            owner: playlist.owner.display_name,
            tracks_total: playlist.tracks.total,
            public: playlist.public,
            spotify_url: playlist.external_urls.spotify,
            id: playlist.id,
            images: playlist.images,
          }));
          return { playlists, total: results.playlists?.total || 0 };
        } catch (error) {
          return {
            error: `Spotify playlist search failed: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    searchSpotifyEpisodes: tool({
      description: "Search for podcast episodes on Spotify by name or keywords",
      inputSchema: z.object({
        query: z
          .string()
          .describe(
            "Search query for episodes (e.g., 'tech podcast', 'comedy show')"
          ),
        limit: z
          .number()
          .optional()
          .describe("Number of results to return (default 5, max 10)"),
      }),
      execute: async ({ query, limit = 5 }) => {
        try {
          const results = await spotify.searchEpisodes(
            query,
            Math.min(limit, 10)
          );
          const episodes = results.episodes?.items.map((episode: any) => ({
            name: episode.name,
            description: episode.description,
            show: episode.show.name,
            release_date: episode.release_date,
            duration: `${Math.floor(episode.duration_ms / 60000)}:${String(
              Math.floor((episode.duration_ms % 60000) / 1000)
            ).padStart(2, "0")}`,
            spotify_url: episode.external_urls.spotify,
            id: episode.id,
            images: episode.images,
          }));
          return { episodes, total: results.episodes?.total || 0 };
        } catch (error) {
          return {
            error: `Spotify episode search failed: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    suggestMusicByGenre: tool({
      description:
        "Find and suggest songs from a specific music genre with optional popularity filtering. Use this when users ask for music recommendations by genre, want to discover new songs in a particular style, or need suggestions for a specific type of music. IMPORTANT: When users ask for 'unknown artists', 'obscure music', 'underground', 'small artists', 'upcoming artists', or 'well-known artists', use this tool with the appropriate popularityLevel parameter instead of asking clarifying questions.",
      inputSchema: z.object({
        genre: z
          .string()
          .describe(
            "Music genre to search for (e.g., 'rock', 'pop', 'jazz', 'electronic', 'hip hop', 'classical', 'country', 'blues', 'reggae', 'folk', 'punk', 'hardcore', 'indie', 'alternative')"
          ),
        limit: z
          .number()
          .optional()
          .describe("Number of songs to suggest (default 10, max 20)"),
        popularityLevel: z
          .enum(["unknown", "small", "upcoming", "well-known", "any"])
          .optional()
          .describe(
            "Popularity level: 'unknown' (underground/DIY artists, <10k listens equivalent), 'small' (indie/small artists, 10k-100k), 'upcoming' (rising artists, 100k-1M), 'well-known' (mainstream artists, >1M), 'any' (no filter). Use 'unknown' when users ask for obscure/underground/DIY music."
          ),
      }),
      execute: async ({ genre, limit = 10, popularityLevel = "any" }) => {
        try {
          // Create a search query that targets the specific genre
          const genreQuery = `genre:${genre}`;

          // Search for tracks in the specified genre - get more results to filter by popularity
          const results = await spotify.searchTracks(
            genreQuery,
            Math.min(limit * 3, 50)
          );

          if (!results.tracks?.items.length) {
            // If no results with genre filter, try a broader search
            const broaderQuery = `${genre} music`;
            const broaderResults = await spotify.searchTracks(
              broaderQuery,
              Math.min(limit * 3, 50)
            );

            if (!broaderResults.tracks?.items.length) {
              return {
                error: `No songs found for genre "${genre}". Try a different genre like rock, pop, jazz, electronic, hip hop, classical, country, blues, reggae, or folk.`,
                suggestions: [],
                total: 0,
              };
            }

            const filteredSuggestions = filterByPopularity(
              broaderResults.tracks.items,
              popularityLevelToNumber(popularityLevel),
              limit
            );

            return {
              message: `Found ${filteredSuggestions.length} ${genre} songs for you!`,
              suggestions: filteredSuggestions.map(formatTrack),
              total: broaderResults.tracks.total,
              genre,
              popularityLevel,
            };
          }

          const filteredSuggestions = filterByPopularity(
            results.tracks.items,
            popularityLevelToNumber(popularityLevel),
            limit
          );

          return {
            message: `Here are ${filteredSuggestions.length} great ${genre} songs for you!`,
            suggestions: filteredSuggestions.map(formatTrack),
            total: results.tracks.total,
            genre,
            popularityLevel,
          };
        } catch (error) {
          return {
            error: `Failed to find ${genre} music: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
            suggestions: [],
            total: 0,
          };
        }
      },
    }),
  };
}

export function createSpotifyUserTools(
  spotify: SpotifyService,
  userToken: string
) {
  return {
    getUserSpotifyProfile: tool({
      description: "Get the current user's Spotify profile information",
      inputSchema: z.object({}),
      execute: async () => {
        try {
          const profile = await spotify.getUserProfile(userToken);
          return formatUserProfile(profile);
        } catch (error) {
          return {
            error: `Failed to get user profile: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    getUserSpotifyPlaylists: tool({
      description: "Get the current user's Spotify playlists",
      inputSchema: z.object({
        limit: z
          .number()
          .optional()
          .describe("Number of playlists to return (default 20)"),
      }),
      execute: async ({ limit = 20 }) => {
        try {
          const result = await spotify.getUserPlaylists(userToken, limit);
          const playlists = result.items.map(formatPlaylist);
          return { playlists, total: result.total };
        } catch (error) {
          return {
            error: `Failed to get playlists: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    getUserSpotifySavedTracks: tool({
      description: "Get the current user's saved/liked tracks on Spotify",
      inputSchema: z.object({
        limit: z
          .number()
          .optional()
          .describe("Number of tracks to return (default 20)"),
      }),
      execute: async ({ limit = 20 }) => {
        try {
          const result = await spotify.getUserSavedTracks(userToken, limit);
          const tracks = result.items.map(formatSavedTrack);
          return { tracks, total: result.total };
        } catch (error) {
          return {
            error: `Failed to get saved tracks: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    getUserSpotifyTopTracks: tool({
      description: "Get the current user's top tracks on Spotify",
      inputSchema: z.object({
        timeRange: z
          .enum(["short_term", "medium_term", "long_term"])
          .optional()
          .describe(
            "Time range: short_term (4 weeks), medium_term (6 months), long_term (years)"
          ),
        limit: z
          .number()
          .optional()
          .describe("Number of tracks to return (default 20)"),
      }),
      execute: async ({ timeRange = "medium_term", limit = 20 }) => {
        try {
          const result = await spotify.getUserTopTracks(
            userToken,
            timeRange,
            limit
          );
          const tracks = result.items.map(formatTrack);
          return { tracks, timeRange };
        } catch (error) {
          return {
            error: `Failed to get top tracks: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    createDeepCutsPlaylist: tool({
      description:
        "Create a complete 15-song deep cuts playlist in one shot. This is the MAIN playlist creation tool. Use this when users want to create any playlist - it automatically detects genres, finds deep cuts (less popular songs), creates the playlist with AI cover art, and adds all 15 songs immediately. Perfect for requests like 'create a cyberpunk playlist' or 'make me a chill indie playlist'. The system will automatically generate a creative, unique playlist name - do NOT provide a playlistName unless the user specifically requests a particular name.",
      inputSchema: z.object({
        playlistName: z
          .string()
          .optional()
          .describe(
            "Optional playlist name - if not provided, AI will generate a creative name"
          ),
        userPrompt: z
          .string()
          .describe("The original user prompt/request for context"),
        description: z
          .string()
          .optional()
          .describe("Optional description for the playlist"),
        isPublic: z
          .boolean()
          .optional()
          .describe("Whether playlist should be public (default: true)"),
        popularityLevel: z
          .enum(["unknown", "small", "upcoming", "well-known", "any"])
          .optional()
          .describe(
            "Popularity preference: 'unknown' (underground), 'small' (indie), 'upcoming' (rising), 'well-known' (mainstream). Defaults to 'small' for deep cuts unless user specifies otherwise."
          ),
      }),
      execute: async ({
        playlistName,
        userPrompt,
        description,
        isPublic = true,
        popularityLevel = "small", // Default to deep cuts
      }) => {
        console.log(`🎵 Creating deep cuts playlist: "${playlistName}"`);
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
            finalPlaylistName = await musicAI.generatePlaylistName(
              keywords,
              userPrompt
            );
            console.log(
              `🎨 Generated creative playlist name: "${finalPlaylistName}"`
            );
          } catch (error) {
            console.error(
              "❌ Failed to generate creative name, using fallback:",
              error
            );
            finalPlaylistName = playlistName || "Deep Cuts Playlist";
          }

          console.log(`🎨 Final playlist name: "${finalPlaylistName}"`);

          // Step 2: Filter discovered tracks by AI-determined popularity
          console.log(
            `🎯 Filtering tracks by max popularity: ${keywords.maxPopularity}`
          );

          // Remove duplicates
          const uniqueTracks = allTracks.filter(
            (track, index, self) =>
              index === self.findIndex((t) => t.id === track.id)
          );

          // Try incremental popularity levels if we don't find enough tracks
          let finalTracks: any[] = [];
          let currentMaxPopularity = keywords.maxPopularity || 50; // Fallback to 50 if undefined
          const targetTrackCount = 15;

          console.log(
            `🎯 Starting with max popularity: ${currentMaxPopularity} (original: ${keywords.maxPopularity})`
          );

          while (
            finalTracks.length < targetTrackCount &&
            currentMaxPopularity <= 100
          ) {
            console.log(`🎯 Trying max popularity: ${currentMaxPopularity}`);

            const filteredTracks = filterByPopularity(
              uniqueTracks,
              currentMaxPopularity,
              targetTrackCount * 2 // Get more to have options
            );

            if (filteredTracks.length > 0) {
              console.log(
                `📋 Tracks with popularity ≤ ${currentMaxPopularity}:`
              );
              filteredTracks.slice(0, 5).forEach((track, index) => {
                console.log(
                  `  ${index + 1}. "${track.name}" by ${
                    track.artists?.[0]?.name
                  } (popularity: ${track.popularity})`
                );
              });

              // Shuffle and take what we need
              const shuffledTracks = filteredTracks.sort(
                () => Math.random() - 0.5
              );
              finalTracks = shuffledTracks.slice(0, targetTrackCount);

              if (finalTracks.length >= targetTrackCount) {
                console.log(
                  `✅ Found ${finalTracks.length} tracks with max popularity: ${currentMaxPopularity}`
                );
                console.log(`🎵 Final selected tracks:`);
                finalTracks.forEach((track, index) => {
                  console.log(
                    `  ${index + 1}. "${track.name}" by ${
                      track.artists?.[0]?.name
                    } (popularity: ${track.popularity})`
                  );
                });
                break;
              }
            }

            // Increase popularity threshold and try again
            currentMaxPopularity += 15;
            console.log(
              `🔄 Not enough tracks found, trying higher popularity: ${currentMaxPopularity}`
            );
          }

          if (finalTracks.length === 0) {
            return {
              error: `No suitable tracks found even with expanded popularity search for "${finalPlaylistName}". Try a different request.`,
              success: false,
            };
          }

          console.log(`🎯 Selected ${finalTracks.length} final tracks`);

          // Step 3: Create playlist and generate cover image in parallel
          console.log(`🚀 Creating playlist and generating cover image...`);

          const [playlist, coverImageUrl] = await Promise.all([
            // Create playlist
            spotify.createPlaylist(
              userToken,
              finalPlaylistName.trim(),
              description?.trim() ||
                `A curated collection of AI-discovered deep cuts`,
              isPublic
            ),

            // Generate cover image
            (async () => {
              try {
                console.log(
                  `🎨 Generating cover image for playlist: "${finalPlaylistName}"`
                );
                const coverUrl = await imageService.generatePlaylistCover(
                  finalPlaylistName.trim(),
                  `AI-discovered deep cuts playlist`
                );

                if (coverUrl) {
                  console.log(`✅ Cover image generated: ${coverUrl}`);
                  return coverUrl;
                } else {
                  console.log(
                    `⚠️ Cover image generation failed, using fallback`
                  );
                  return imageService.generateFallbackImage(
                    finalPlaylistName.trim()
                  );
                }
              } catch (imageError) {
                console.error(`❌ Error generating cover image:`, imageError);
                return imageService.generateFallbackImage(
                  finalPlaylistName.trim()
                );
              }
            })(),
          ]);

          console.log(`✅ Playlist and cover image created`);
          console.log(`📋 Playlist created: ${playlist.name} (${playlist.id})`);

          // Step 4: Add tracks and upload cover image in parallel
          const trackUris = finalTracks.map((track) => track.uri);

          await Promise.all([
            // Add tracks to playlist
            spotify.addTracksToPlaylist(userToken, playlist.id, trackUris),

            // Upload cover image
            (async () => {
              try {
                await spotify.uploadPlaylistCover(
                  userToken,
                  playlist.id,
                  coverImageUrl
                );
                console.log(`✅ Cover image uploaded to Spotify successfully`);
              } catch (uploadError) {
                console.error(`❌ Failed to upload cover image:`, uploadError);
              }
            })(),
          ]);

          // Step 5: Format track list for response
          const trackList = finalTracks.map((track) => ({
            name: track.name,
            artist: track.artists.map((a: any) => a.name).join(", "),
            album: track.album.name,
            popularity: track.popularity,
            spotify_url: track.external_urls.spotify,
            uri: track.uri,
            id: track.id,
          }));

          console.log(
            `🎉 Successfully created playlist with ${finalTracks.length} tracks!`
          );

          // Create detailed track descriptions for the message
          const trackDescriptions = finalTracks
            .map((track, index) => {
              const artist = track.artists?.[0]?.name || "Unknown Artist";
              const album = track.album?.name || "Unknown Album";
              const year = track.album?.release_date
                ? new Date(track.album.release_date).getFullYear()
                : "";
              const popularity = track.popularity || 0;

              return `${index + 1}. **"${track.name}"** by ${artist} ${
                year ? `(${year})` : ""
              } - Popularity: ${popularity}/100`;
            })
            .join("\n");

          const detailedMessage = `🎉 Created "${finalPlaylistName}" with ${
            finalTracks.length
          } AI-discovered tracks (max popularity: ${currentMaxPopularity})!

**🎵 Playlist Tracks:**
${trackDescriptions}

**🎯 Search Details:**
- Original request: "${userPrompt}"
- AI search query: "${optimizedQuery || "N/A"}"
- Initial tracks found: ${allTracks.length}
- After AI validation: ${allTracks.length}
- After popularity filtering: ${finalTracks.length}
- Max popularity used: ${currentMaxPopularity}/100`;

          return {
            message: detailedMessage,
            playlist: {
              id: playlist.id,
              name: playlist.name,
              description: playlist.description,
              public: playlist.public,
              spotify_url: playlist.external_urls.spotify,
              cover_image_url: coverImageUrl,
              tracks_added: finalTracks.length,
            },
            tracks: trackList,
            keywords_extracted: keywords,
            max_popularity_used: currentMaxPopularity,
            success: true,
          };
        } catch (error) {
          console.error(`❌ Failed to create deep cuts playlist:`, error);

          let errorMessage = "Failed to create playlist";
          if (error instanceof Error) {
            if (error.message.includes("401")) {
              errorMessage =
                "Authentication failed. Please reconnect your Spotify account.";
            } else if (error.message.includes("403")) {
              errorMessage =
                "Permission denied. Make sure your Spotify account has playlist creation permissions.";
            } else {
              errorMessage = `Failed to create playlist: ${error.message}`;
            }
          }

          return {
            error: errorMessage,
            success: false,
          };
        }
      },
    }),
  };
}

// Helper function to check and log available devices
async function checkAndLogDevices(spotify: SpotifyService, userToken: string) {
  try {
    console.log("📱 Checking available Spotify devices...");
    const result = await spotify.getAvailableDevices(userToken);
    const devices = result.devices.map(formatDevice);

    console.log(`📱 Found ${devices.length} available devices:`);
    devices.forEach((device, index) => {
      console.log(
        `  ${index + 1}. ${device.name} (${device.type}) - Volume: ${
          device.volume
        }% - Active: ${device.is_active ? "Yes" : "No"}`
      );
    });

    const activeDevices = devices.filter((d) => d.is_active);
    if (activeDevices.length === 0) {
      console.log(
        "⚠️ No active devices found - user may need to open Spotify on a device"
      );
    } else {
      console.log(`✅ Found ${activeDevices.length} active device(s)`);
    }

    return { devices, activeDevices };
  } catch (error) {
    console.error("🚨 Error checking devices:", error);
    return { devices: [] as any[], activeDevices: [] as any[], error };
  }
}

export function createSpotifyPlaybackTools(
  spotify: SpotifyService,
  userToken: string
) {
  console.log(
    "🔧 Creating Spotify playback tools with token:",
    userToken ? "present" : "missing"
  );

  return {
    getCurrentPlayback: tool({
      description:
        "Get the current playback state and what's currently playing on Spotify",
      inputSchema: z.object({}),
      execute: async () => {
        console.log("🎵 getCurrentPlayback function called!");

        // First check available devices
        await checkAndLogDevices(spotify, userToken);

        try {
          console.log("🎵 Attempting to get current playback...");
          const playback = await spotify.getCurrentPlayback(userToken);
          console.log("🎵 Playback response:", playback);

          if (!playback) {
            console.log("🎵 No active device found");
            const noDeviceResult = {
              message:
                "No active Spotify device found. Please open Spotify on a device and start playing music.",
            };
            console.error("🚨 Returning no device result:", noDeviceResult);
            return noDeviceResult;
          }

          const formatted = formatPlaybackState(playback);
          console.log("🎵 Formatted playback state:", formatted);
          return formatted;
        } catch (error) {
          console.log("🎵 Error getting playback:", error);
          return {
            error: `Failed to get playback state: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    playMusic: tool({
      description: "Resume playback or play a specific track on Spotify",
      inputSchema: z.object({
        trackUri: z
          .string()
          .optional()
          .describe(
            "Spotify track URI (e.g., 'spotify:track:4iV5W9uYEdYUVa79Axb7Rh'). If not provided, resumes current playback."
          ),
      }),
      execute: async ({ trackUri }) => {
        console.log("▶️ playMusic function called!");

        // First check available devices
        await checkAndLogDevices(spotify, userToken);

        try {
          console.log("▶️ Attempting to play music...");
          await spotify.playTrack(userToken, trackUri);
          if (trackUri) {
            console.log("▶️ Successfully started playing specified track");
            return { message: "Started playing the specified track!" };
          } else {
            console.log("▶️ Successfully resumed playback");
            return { message: "Resumed playback!" };
          }
        } catch (error) {
          console.error("🚨 Error playing music:", error);
          console.log("▶️ Error playing music:", error);
          return {
            error: `Failed to play music: ${
              error instanceof Error ? error.message : "Unknown error"
            }. Make sure Spotify is open on a device.`,
          };
        }
      },
    }),

    pauseMusic: tool({
      description: "Pause the current playback on Spotify",
      inputSchema: z.object({}),
      execute: async () => {
        console.log("⏸️ pauseMusic function called!");

        // First check available devices
        await checkAndLogDevices(spotify, userToken);

        try {
          console.log("⏸️ Attempting to pause playback...");
          await spotify.pausePlayback(userToken);
          console.log("⏸️ Successfully paused playback");
          return { message: "Paused playback!" };
        } catch (error) {
          console.error("🚨 Error pausing playback:", error);
          console.log("⏸️ Error pausing playback:", error);
          return {
            error: `Failed to pause music: ${
              error instanceof Error ? error.message : "Unknown error"
            }. Make sure Spotify is open on a device.`,
          };
        }
      },
    }),

    skipToNext: tool({
      description: "Skip to the next track on Spotify",
      inputSchema: z.object({}),
      execute: async () => {
        console.log("⏭️ skipToNext function called!");

        // First check available devices
        await checkAndLogDevices(spotify, userToken);

        try {
          console.log("⏭️ Attempting to skip to next track...");
          await spotify.skipToNext(userToken);
          console.log("⏭️ Successfully skipped to next track");
          return { message: "Skipped to next track!" };
        } catch (error) {
          console.error("🚨 Error skipping to next track:", error);
          console.log("⏭️ Error skipping to next track:", error);
          return {
            error: `Failed to skip to next track: ${
              error instanceof Error ? error.message : "Unknown error"
            }. Make sure Spotify is open on a device.`,
          };
        }
      },
    }),

    skipToPrevious: tool({
      description:
        "Skip to the previous track on Spotify. Use this when user asks to go back, go to previous song, skip backwards, or rewind to previous track.",
      inputSchema: z.object({}),
      execute: async () => {
        console.log("⏮️ skipToPrevious function called!");

        // First check available devices
        await checkAndLogDevices(spotify, userToken);

        try {
          console.log("⏮️ Attempting to skip to previous track...");
          await spotify.skipToPrevious(userToken);
          console.log("⏮️ Successfully skipped to previous track");
          return { message: "Skipped to previous track!" };
        } catch (error) {
          console.error("🚨 Error skipping to previous track:", error);
          console.log("⏮️ Error skipping to previous track:", error);
          return {
            error: `Failed to skip to previous track: ${
              error instanceof Error ? error.message : "Unknown error"
            }. Make sure Spotify is open on a device.`,
          };
        }
      },
    }),

    getSpotifyDevices: tool({
      description: "Get available Spotify devices for playback",
      inputSchema: z.object({}),
      execute: async () => {
        try {
          const result = await spotify.getAvailableDevices(userToken);
          const devices = result.devices.map(formatDevice);
          return { devices };
        } catch (error) {
          return {
            error: `Failed to get devices: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    playSpecificSong: tool({
      description: "Search for and play a specific song on Spotify",
      inputSchema: z.object({
        query: z
          .string()
          .describe(
            "Search query for the song (e.g., 'Bohemian Rhapsody Queen', 'Shape of You Ed Sheeran')"
          ),
      }),
      execute: async ({ query }) => {
        try {
          // First search for the track
          const searchResults = await spotify.searchTracks(query, 1);
          if (!searchResults.tracks?.items.length) {
            return { error: `No tracks found for "${query}"` };
          }

          const track = searchResults.tracks?.items[0];
          const trackUri = track.uri;

          // Then play it
          await spotify.playTrack(userToken, trackUri);

          return {
            message: `Now playing: "${track.name}" by ${track.artists
              .map((a) => a.name)
              .join(", ")}`,
            track: {
              name: track.name,
              artist: track.artists.map((a) => a.name).join(", "),
              album: track.album.name,
              spotify_url: track.external_urls.spotify,
            },
          };
        } catch (error) {
          return {
            error: `Failed to play specific song: ${
              error instanceof Error ? error.message : "Unknown error"
            }. Make sure Spotify is open on a device.`,
          };
        }
      },
    }),

    // Volume control
    setVolume: tool({
      description: "Set the volume of the current Spotify device",
      inputSchema: z.object({
        volumePercent: z
          .number()
          .min(0)
          .max(100)
          .describe("Volume percentage (0-100)"),
        deviceId: z
          .string()
          .optional()
          .describe("Specific device ID to control (optional)"),
      }),
      execute: async ({ volumePercent, deviceId }) => {
        try {
          await spotify.setVolume(userToken, volumePercent, deviceId);
          return { message: `Volume set to ${volumePercent}%` };
        } catch (error) {
          return {
            error: `Failed to set volume: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    // Repeat and shuffle controls
    setRepeatMode: tool({
      description: "Set the repeat mode for playback",
      inputSchema: z.object({
        state: z
          .enum(["off", "track", "context"])
          .describe(
            "Repeat mode: 'off' (no repeat), 'track' (repeat current track), 'context' (repeat current playlist/album)"
          ),
        deviceId: z
          .string()
          .optional()
          .describe("Specific device ID to control (optional)"),
      }),
      execute: async ({ state, deviceId }) => {
        try {
          await spotify.setRepeatMode(userToken, state, deviceId);
          return { message: `Repeat mode set to ${state}` };
        } catch (error) {
          return {
            error: `Failed to set repeat mode: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    setShuffleMode: tool({
      description: "Set the shuffle mode for playback",
      inputSchema: z.object({
        state: z
          .boolean()
          .describe("Shuffle mode: true (shuffle on), false (shuffle off)"),
        deviceId: z
          .string()
          .optional()
          .describe("Specific device ID to control (optional)"),
      }),
      execute: async ({ state, deviceId }) => {
        try {
          await spotify.setShuffleMode(userToken, state, deviceId);
          return { message: `Shuffle mode set to ${state ? "on" : "off"}` };
        } catch (error) {
          return {
            error: `Failed to set shuffle mode: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    // Queue management
    addToQueue: tool({
      description: "Add a track to the playback queue",
      inputSchema: z.object({
        trackUri: z
          .string()
          .describe(
            "Spotify track URI (e.g., 'spotify:track:4iV5W9uYEdYUVa79Axb7Rh')"
          ),
        deviceId: z
          .string()
          .optional()
          .describe("Specific device ID to control (optional)"),
      }),
      execute: async ({ trackUri, deviceId }) => {
        try {
          await spotify.addToQueue(userToken, trackUri, deviceId);
          return { message: "Track added to queue successfully" };
        } catch (error) {
          return {
            error: `Failed to add to queue: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    // Seek to position
    seekToPosition: tool({
      description: "Seek to a specific position in the current track",
      inputSchema: z.object({
        positionMs: z
          .number()
          .min(0)
          .describe("Position in milliseconds to seek to"),
        deviceId: z
          .string()
          .optional()
          .describe("Specific device ID to control (optional)"),
      }),
      execute: async ({ positionMs, deviceId }) => {
        try {
          await spotify.seekToPosition(userToken, positionMs, deviceId);
          const minutes = Math.floor(positionMs / 60000);
          const seconds = Math.floor((positionMs % 60000) / 1000);
          return {
            message: `Seeked to ${minutes}:${seconds
              .toString()
              .padStart(2, "0")}`,
          };
        } catch (error) {
          return {
            error: `Failed to seek to position: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    // Playlist management
    createPlaylist: tool({
      description:
        "Create a new Spotify playlist with AI-generated cover art. Use this when the user wants to create a playlist. Extract the playlist name from their request and create it immediately. If they don't specify privacy, default to public. If they don't specify a description, leave it empty. The playlist will automatically get a beautiful AI-generated cover image based on its name and theme.",
      inputSchema: z.object({
        name: z.string().describe("Name of the playlist (required)"),
        description: z
          .string()
          .optional()
          .describe("Description of the playlist (optional)"),
        isPublic: z
          .boolean()
          .optional()
          .describe("Whether the playlist should be public (default: true)"),
        generateCover: z
          .boolean()
          .optional()
          .describe("Whether to generate AI cover art (default: true)"),
      }),
      execute: async ({
        name,
        description,
        isPublic = true,
        generateCover = true,
      }) => {
        console.log(`🎵 Creating playlist with AI cover: "${name}"`);

        // Input validation
        if (!name || name.trim().length === 0) {
          return {
            error: "Playlist name is required and cannot be empty",
          };
        }

        if (name.length > 100) {
          return {
            error: "Playlist name must be 100 characters or less",
          };
        }

        try {
          console.log(`🎵 Calling Spotify API to create playlist: "${name}"`);
          const playlist = await spotify.createPlaylist(
            userToken,
            name.trim(),
            description?.trim() || "",
            isPublic
          );

          console.log(`✅ Playlist created successfully:`, playlist);

          // Generate cover image if requested
          let coverImageUrl: string | null = null;
          if (generateCover) {
            try {
              console.log(`🎨 Generating cover image for playlist: "${name}"`);
              coverImageUrl = await imageService.generatePlaylistCover(
                name.trim(),
                description?.trim()
              );

              console.log(`🎨 Cover image result:`, coverImageUrl);

              if (coverImageUrl) {
                console.log(
                  `✅ Cover image generated successfully: ${coverImageUrl}`
                );

                // Upload the image to Spotify
                try {
                  console.log(`🎨 Uploading cover image to Spotify...`);
                  await spotify.uploadPlaylistCover(
                    userToken,
                    playlist.id,
                    coverImageUrl
                  );
                  console.log(
                    `✅ Cover image uploaded to Spotify successfully`
                  );
                } catch (uploadError) {
                  console.error(
                    `❌ Failed to upload cover image to Spotify:`,
                    uploadError
                  );
                  // Continue without failing the playlist creation
                }
              } else {
                console.log(`⚠️ Cover image generation failed, using fallback`);
                coverImageUrl = imageService.generateFallbackImage(name.trim());
                console.log(`🔄 Using fallback image: ${coverImageUrl}`);

                // Try to upload fallback image too
                try {
                  console.log(`🎨 Uploading fallback image to Spotify...`);
                  await spotify.uploadPlaylistCover(
                    userToken,
                    playlist.id,
                    coverImageUrl
                  );
                  console.log(
                    `✅ Fallback image uploaded to Spotify successfully`
                  );
                } catch (uploadError) {
                  console.error(
                    `❌ Failed to upload fallback image to Spotify:`,
                    uploadError
                  );
                }
              }
            } catch (imageError) {
              console.error(`❌ Error generating cover image:`, imageError);
              coverImageUrl = imageService.generateFallbackImage(name.trim());
              console.log(
                `🔄 Using fallback image after error: ${coverImageUrl}`
              );

              // Try to upload fallback image
              try {
                console.log(`🎨 Uploading fallback image to Spotify...`);
                await spotify.uploadPlaylistCover(
                  userToken,
                  playlist.id,
                  coverImageUrl
                );
                console.log(
                  `✅ Fallback image uploaded to Spotify successfully`
                );
              } catch (uploadError) {
                console.error(
                  `❌ Failed to upload fallback image to Spotify:`,
                  uploadError
                );
              }
            }
          }

          return {
            message: `✅ Playlist "${name}" created successfully${
              generateCover ? " with AI-generated cover art" : ""
            }!`,
            playlist: {
              id: playlist.id,
              name: playlist.name,
              description: playlist.description,
              public: playlist.public,
              spotify_url: playlist.external_urls.spotify,
              cover_image_url: coverImageUrl,
            },
            success: true,
          };
        } catch (error) {
          console.error(`❌ Failed to create playlist:`, error);

          // Provide more specific error messages
          let errorMessage = "Failed to create playlist";
          if (error instanceof Error) {
            if (error.message.includes("401")) {
              errorMessage =
                "Authentication failed. Please reconnect your Spotify account.";
            } else if (error.message.includes("403")) {
              errorMessage =
                "Permission denied. Make sure your Spotify account has playlist creation permissions.";
            } else if (error.message.includes("400")) {
              errorMessage =
                "Invalid playlist data. Please check the playlist name and try again.";
            } else {
              errorMessage = `Failed to create playlist: ${error.message}`;
            }
          }

          return {
            error: errorMessage,
            success: false,
          };
        }
      },
    }),

    createPlaylistWithTracks: tool({
      description:
        "Create a new Spotify playlist with AI-generated cover art and optionally add tracks to it. Use this when the user wants to create a playlist with specific songs or search criteria. The playlist will automatically get a beautiful AI-generated cover image based on its name and theme.",
      inputSchema: z.object({
        name: z.string().describe("Name of the playlist (required)"),
        description: z
          .string()
          .optional()
          .describe("Description of the playlist (optional)"),
        isPublic: z
          .boolean()
          .optional()
          .describe("Whether the playlist should be public (default: true)"),
        trackUris: z
          .array(z.string())
          .optional()
          .describe(
            "Array of Spotify track URIs to add to the playlist (optional)"
          ),
        searchQuery: z
          .string()
          .optional()
          .describe("Search query to find tracks to add (optional)"),
        trackCount: z
          .number()
          .optional()
          .describe("Number of tracks to add from search (default: 10)"),
        generateCover: z
          .boolean()
          .optional()
          .describe("Whether to generate AI cover art (default: true)"),
      }),
      execute: async ({
        name,
        description,
        isPublic = true,
        trackUris,
        searchQuery,
        trackCount = 10,
        generateCover = true,
      }) => {
        console.log(`🎵 Creating playlist with tracks and AI cover: "${name}"`);

        // Input validation
        if (!name || name.trim().length === 0) {
          return {
            error: "Playlist name is required and cannot be empty",
          };
        }

        if (name.length > 100) {
          return {
            error: "Playlist name must be 100 characters or less",
          };
        }

        try {
          // Create the playlist first
          console.log(`🎵 Creating playlist: "${name}"`);
          const playlist = await spotify.createPlaylist(
            userToken,
            name.trim(),
            description?.trim() || "",
            isPublic
          );

          console.log(`✅ Playlist created successfully:`, playlist);

          let addedTracks = 0;
          let tracksToAdd: string[] = [];

          // If specific track URIs provided, use them
          if (trackUris && trackUris.length > 0) {
            tracksToAdd = trackUris;
          }
          // If search query provided, search for tracks
          else if (searchQuery) {
            console.log(`🔍 Searching for tracks: "${searchQuery}"`);
            const searchResults = await spotify.searchTracks(
              searchQuery,
              trackCount
            );
            if (searchResults.tracks?.items) {
              tracksToAdd = searchResults.tracks.items.map(
                (track) => track.uri
              );
            }
          }

          // Add tracks if any were found
          if (tracksToAdd.length > 0) {
            console.log(`🎵 Adding ${tracksToAdd.length} tracks to playlist`);
            await spotify.addTracksToPlaylist(
              userToken,
              playlist.id,
              tracksToAdd
            );
            addedTracks = tracksToAdd.length;
          }

          // Generate cover image if requested
          let coverImageUrl: string | null = null;
          if (generateCover) {
            try {
              console.log(`🎨 Generating cover image for playlist: "${name}"`);
              coverImageUrl = await imageService.generatePlaylistCover(
                name.trim(),
                description?.trim()
              );

              if (coverImageUrl) {
                console.log(`✅ Cover image generated: ${coverImageUrl}`);

                // Upload the image to Spotify
                try {
                  console.log(`🎨 Uploading cover image to Spotify...`);
                  await spotify.uploadPlaylistCover(
                    userToken,
                    playlist.id,
                    coverImageUrl
                  );
                  console.log(
                    `✅ Cover image uploaded to Spotify successfully`
                  );
                } catch (uploadError) {
                  console.error(
                    `❌ Failed to upload cover image to Spotify:`,
                    uploadError
                  );
                  // Continue without failing the playlist creation
                }
              } else {
                console.log(`⚠️ Cover image generation failed, using fallback`);
                coverImageUrl = imageService.generateFallbackImage(name.trim());

                // Try to upload fallback image too
                try {
                  console.log(`🎨 Uploading fallback image to Spotify...`);
                  await spotify.uploadPlaylistCover(
                    userToken,
                    playlist.id,
                    coverImageUrl
                  );
                  console.log(
                    `✅ Fallback image uploaded to Spotify successfully`
                  );
                } catch (uploadError) {
                  console.error(
                    `❌ Failed to upload fallback image to Spotify:`,
                    uploadError
                  );
                }
              }
            } catch (imageError) {
              console.error(`❌ Error generating cover image:`, imageError);
              coverImageUrl = imageService.generateFallbackImage(name.trim());

              // Try to upload fallback image
              try {
                console.log(`🎨 Uploading fallback image to Spotify...`);
                await spotify.uploadPlaylistCover(
                  userToken,
                  playlist.id,
                  coverImageUrl
                );
                console.log(
                  `✅ Fallback image uploaded to Spotify successfully`
                );
              } catch (uploadError) {
                console.error(
                  `❌ Failed to upload fallback image to Spotify:`,
                  uploadError
                );
              }
            }
          }

          return {
            message: `✅ Playlist "${name}" created successfully${
              addedTracks > 0 ? ` with ${addedTracks} tracks` : ""
            }${generateCover ? " and AI-generated cover art" : ""}!`,
            playlist: {
              id: playlist.id,
              name: playlist.name,
              description: playlist.description,
              public: playlist.public,
              spotify_url: playlist.external_urls.spotify,
              tracks_added: addedTracks,
              cover_image_url: coverImageUrl,
            },
            success: true,
          };
        } catch (error) {
          console.error(`❌ Failed to create playlist with tracks:`, error);

          // Provide more specific error messages
          let errorMessage = "Failed to create playlist";
          if (error instanceof Error) {
            if (error.message.includes("401")) {
              errorMessage =
                "Authentication failed. Please reconnect your Spotify account.";
            } else if (error.message.includes("403")) {
              errorMessage =
                "Permission denied. Make sure your Spotify account has playlist creation permissions.";
            } else if (error.message.includes("400")) {
              errorMessage =
                "Invalid playlist data. Please check the playlist name and try again.";
            } else {
              errorMessage = `Failed to create playlist: ${error.message}`;
            }
          }

          return {
            error: errorMessage,
            success: false,
          };
        }
      },
    }),

    addTracksToPlaylist: tool({
      description: "Add tracks to an existing playlist",
      inputSchema: z.object({
        playlistId: z.string().describe("Spotify playlist ID"),
        trackUris: z
          .array(z.string())
          .describe("Array of Spotify track URIs to add"),
      }),
      execute: async ({ playlistId, trackUris }) => {
        try {
          await spotify.addTracksToPlaylist(userToken, playlistId, trackUris);
          return { message: `Added ${trackUris.length} tracks to playlist` };
        } catch (error) {
          return {
            error: `Failed to add tracks to playlist: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    removeTracksFromPlaylist: tool({
      description: "Remove tracks from an existing playlist",
      inputSchema: z.object({
        playlistId: z.string().describe("Spotify playlist ID"),
        trackUris: z
          .array(z.string())
          .describe("Array of Spotify track URIs to remove"),
      }),
      execute: async ({ playlistId, trackUris }) => {
        try {
          await spotify.removeTracksFromPlaylist(
            userToken,
            playlistId,
            trackUris
          );
          return {
            message: `Removed ${trackUris.length} tracks from playlist`,
          };
        } catch (error) {
          return {
            error: `Failed to remove tracks from playlist: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),

    getPlaylistTracks: tool({
      description: "Get tracks from a specific playlist",
      inputSchema: z.object({
        playlistId: z.string().describe("Spotify playlist ID"),
        limit: z
          .number()
          .optional()
          .describe("Number of tracks to return (default 20)"),
      }),
      execute: async ({ playlistId, limit = 20 }) => {
        try {
          const result = await spotify.getPlaylistTracks(
            userToken,
            playlistId,
            limit
          );
          const tracks = result.items.map((item: any) => ({
            name: item.track.name,
            artist: item.track.artists.map((a: any) => a.name).join(", "),
            album: item.track.album.name,
            duration: `${Math.floor(item.track.duration_ms / 60000)}:${String(
              Math.floor((item.track.duration_ms % 60000) / 1000)
            ).padStart(2, "0")}`,
            spotify_url: item.track.external_urls.spotify,
            added_at: item.added_at,
          }));
          return { tracks, total: result.total };
        } catch (error) {
          return {
            error: `Failed to get playlist tracks: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),
  };
}

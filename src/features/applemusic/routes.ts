import { Router, Request, Response } from "express";
import { AppleMusicService } from "./services.js";
import { AppleMusicCredentials } from "./types.js";
import { AppleMusicDataFetcher } from "./tools.js";
import { createClient } from "@supabase/supabase-js";
import { secrets } from "../../config.js";

// Helper function to filter tracks by popularity level (similar to Spotify)
function filterByPopularity(
  songs: any[],
  popularityLevel: string,
  limit: number
): any[] {
  if (popularityLevel === "any") {
    return songs.slice(0, limit);
  }

  // Apple Music doesn't have a direct popularity score like Spotify
  // We'll use chart position, release date, and other factors as proxies
  let filteredSongs: any[] = [];

  switch (popularityLevel) {
    case "unknown":
      // Prefer older songs or songs without chart data
      filteredSongs = songs.filter((song, index) => {
        const releaseYear = new Date(song.attributes.releaseDate).getFullYear();
        return releaseYear < 2020 || index > 15; // Not in top 15 results
      });
      break;
    case "small":
      // Mix of newer and older, avoid top chart positions
      filteredSongs = songs.filter((song, index) => {
        const releaseYear = new Date(song.attributes.releaseDate).getFullYear();
        return (
          (releaseYear >= 2020 && releaseYear < 2023) ||
          (index > 10 && index <= 25)
        );
      });
      break;
    case "upcoming":
      // Recent releases, mid-range chart positions
      filteredSongs = songs.filter((song, index) => {
        const releaseYear = new Date(song.attributes.releaseDate).getFullYear();
        return releaseYear >= 2022 || (index > 5 && index <= 20);
      });
      break;
    case "well-known":
      // Top chart positions, popular artists
      filteredSongs = songs.filter((song, index) => {
        return index <= 15; // Top 15 results are likely more popular
      });
      break;
    default:
      filteredSongs = songs;
  }

  // If we don't have enough songs in the filtered category, expand the criteria
  if (filteredSongs.length < limit && popularityLevel !== "any") {
    // Fallback to a broader selection
    filteredSongs = songs.slice(0, Math.min(limit * 2, songs.length));
  }

  return filteredSongs.slice(0, limit);
}

export function createAppleMusicRoutes(
  credentials: AppleMusicCredentials
): Router {
  const router = Router();
  const appleMusic = new AppleMusicService(credentials);
  const dataFetcher = new AppleMusicDataFetcher(credentials);

  // Initialize Supabase client
  const supabase = createClient(
    secrets.SUPABASE_URL,
    secrets.SUPABASE_ANON_KEY
  );

  // Get Apple Music developer token status
  router.get("/status", async (req: Request, res: Response) => {
    try {
      const token = await appleMusic.getDeveloperToken();
      res.json({
        status: "configured",
        hasToken: !!token,
        message: "Apple Music API is ready",
      });
    } catch (error) {
      console.error("Apple Music status check error:", error);
      res.status(500).json({
        status: "error",
        hasToken: false,
        error: "Apple Music API configuration error",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Get Apple Music developer token for frontend initialization
  router.get("/developer-token", async (req: Request, res: Response) => {
    try {
      const token = await appleMusic.getDeveloperToken();
      res.json({
        token,
        message: "Developer token retrieved successfully",
      });
    } catch (error) {
      console.error("Apple Music developer token error:", error);
      res.status(500).json({
        error: "Failed to get developer token",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Sync Apple Music user data with database
  router.post("/sync-user-data", async (req: Request, res: Response) => {
    const { userId } = req.body;
    const userToken = req.headers["music-user-token"] as string;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    if (!userToken) {
      return res.status(401).json({
        error:
          "Music-User-Token header is required for Apple Music data access",
      });
    }

    try {
      console.log(`🍎 Starting Apple Music data sync for user: ${userId}`);

      // Fetch Apple Music data
      const appleMusicData = await dataFetcher.fetchUserData(userToken);

      // Get current user data to merge with existing Spotify data
      const { data: currentUser, error: fetchError } = await supabase
        .from("users")
        .select("metadata, apple_metadata")
        .eq("id", userId)
        .single();

      if (fetchError && fetchError.code !== "PGRST116") {
        // PGRST116 = no rows returned
        throw fetchError;
      }

      const currentMetadata = currentUser?.metadata || {};
      const currentAppleMetadata = currentUser?.apple_metadata || {};

      // Convert Apple Music data to compatible format
      const appleMusicMetadata =
        AppleMusicDataFetcher.convertToPlaylistGenerationFormat(appleMusicData);

      // Prepare Apple Music specific metadata
      const appleMetadata = {
        ...currentAppleMetadata,
        profile: appleMusicData.profile,
        library_stats: {
          total_tracks: appleMusicData.stats.total_tracks,
          total_playlists: appleMusicData.stats.total_playlists,
          favorite_genres: appleMusicData.stats.favorite_genres,
          top_artists: appleMusicData.stats.top_artists,
        },
        sync_info: {
          last_sync: new Date().toISOString(),
          sync_status: "completed",
          tracks_synced: appleMusicData.stats.total_tracks,
          playlists_synced: appleMusicData.stats.total_playlists,
        },
        preferences: {
          auto_sync: true,
          include_library: true,
          include_playlists: true,
        },
        raw_data: appleMusicData.raw_data,
      };

      // Blend with existing Spotify data if available
      let blendedMetadata;
      if (currentMetadata.spotify_data) {
        console.log("🔄 Blending Apple Music data with existing Spotify data");
        blendedMetadata = AppleMusicDataFetcher.blendMusicData(
          currentMetadata.spotify_data,
          appleMusicData
        );
      } else {
        console.log("🍎 Using Apple Music data only (no Spotify data found)");
        blendedMetadata = appleMusicMetadata;
      }

      // Update user metadata in the main metadata field (for backward compatibility)
      const updatedMetadata = {
        ...currentMetadata,
        apple_music_data: appleMusicData,
        apple_music_profile: appleMusicData.profile,
        // Add blended data for playlist generation
        blended_music_data: blendedMetadata,
        // Keep individual service data for reference
        favorite_genres:
          blendedMetadata.favorite_genres || currentMetadata.favorite_genres,
        top_tracks: blendedMetadata.top_tracks || currentMetadata.top_tracks,
        last_apple_music_sync: new Date().toISOString(),
      };

      // Update both the new Apple Music fields and maintain backward compatibility
      const { data: updatedUser, error: updateError } = await supabase
        .from("users")
        .update({ 
          apple_auth_token: userToken,
          apple_metadata: appleMetadata,
          metadata: updatedMetadata 
        })
        .eq("id", userId)
        .select()
        .single();

      if (updateError) throw updateError;

      console.log("✅ Apple Music data synced successfully");
      console.log(
        `📊 Synced: ${appleMusicData.stats.total_tracks} tracks, ${
          Object.keys(appleMusicData.stats.favorite_genres).length
        } genres`
      );

      res.json({
        message: "Apple Music data synced successfully",
        user: updatedUser,
        stats: {
          apple_music_tracks: appleMusicData.stats.total_tracks,
          apple_music_playlists: appleMusicData.stats.total_playlists,
          apple_music_genres: Object.keys(appleMusicData.stats.favorite_genres)
            .length,
          blended_genres: blendedMetadata.favorite_genres?.length || 0,
          blended_tracks: blendedMetadata.top_tracks?.length || 0,
          has_spotify_data: !!currentMetadata.spotify_data,
          common_genres:
            blendedMetadata.blended_stats?.common_genres?.length || 0,
          common_artists:
            blendedMetadata.blended_stats?.common_artists?.length || 0,
        },
      });
    } catch (error) {
      console.error("❌ Error syncing Apple Music data:", error);
      res.status(500).json({
        error: "Failed to sync Apple Music data",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Search endpoints
  router.get("/search", async (req: Request, res: Response) => {
    try {
      const {
        q: query,
        type = "songs",
        limit = 25,
        storefront = "us",
      } = req.query;

      if (!query) {
        return res
          .status(400)
          .json({ error: "Query parameter 'q' is required" });
      }

      const results = await appleMusic.searchCatalog({
        term: query as string,
        types: type as string,
        limit: parseInt(limit as string),
      });

      res.json({
        message: `Found ${Object.keys(results.results).length} result types`,
        results,
        query,
        type,
        storefront,
      });
    } catch (error) {
      console.error("Apple Music search error:", error);
      res.status(500).json({
        error: "Search failed",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  router.get("/search/songs", async (req: Request, res: Response) => {
    try {
      const { q: query, limit = 25, storefront = "us" } = req.query;

      if (!query) {
        return res
          .status(400)
          .json({ error: "Query parameter 'q' is required" });
      }

      const songs = await appleMusic.searchSongs(
        query as string,
        parseInt(limit as string),
        storefront as string
      );

      const formattedSongs = songs.map((song) => ({
        id: song.id,
        name: song.attributes.name,
        artist: song.attributes.artistName,
        album: song.attributes.albumName,
        duration: appleMusic.formatDuration(song.attributes.durationInMillis),
        genre: song.attributes.genreNames.join(", "),
        releaseDate: song.attributes.releaseDate,
        artwork: song.attributes.artwork
          ? appleMusic.getArtworkUrl(song.attributes.artwork)
          : null,
        previewUrl: song.attributes.previews?.[0]?.url || null,
        appleMusicUrl: song.attributes.url || null,
        isrc: song.attributes.isrc || null,
      }));

      res.json({
        message: `Found ${formattedSongs.length} songs`,
        songs: formattedSongs,
        total: formattedSongs.length,
        query,
        storefront,
      });
    } catch (error) {
      console.error("Apple Music song search error:", error);
      res.status(500).json({
        error: "Song search failed",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  router.get("/search/artists", async (req: Request, res: Response) => {
    try {
      const { q: query, limit = 25, storefront = "us" } = req.query;

      if (!query) {
        return res
          .status(400)
          .json({ error: "Query parameter 'q' is required" });
      }

      const artists = await appleMusic.searchArtists(
        query as string,
        parseInt(limit as string),
        storefront as string
      );

      const formattedArtists = artists.map((artist) => ({
        id: artist.id,
        name: artist.attributes.name,
        genres: artist.attributes.genreNames,
        appleMusicUrl: artist.attributes.url || null,
      }));

      res.json({
        message: `Found ${formattedArtists.length} artists`,
        artists: formattedArtists,
        total: formattedArtists.length,
        query,
        storefront,
      });
    } catch (error) {
      console.error("Apple Music artist search error:", error);
      res.status(500).json({
        error: "Artist search failed",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Genre-based suggestions endpoint (similar to Spotify)
  router.get(
    "/suggestions/genre/:genre",
    async (req: Request, res: Response) => {
      try {
        const { genre } = req.params;
        const limit = parseInt(req.query.limit as string) || 10;
        const popularityLevel = (req.query.popularity as string) || "any";
        const storefront = (req.query.storefront as string) || "us";

        if (!genre) {
          return res.status(400).json({ error: "Genre parameter is required" });
        }

        if (limit < 1 || limit > 50) {
          return res.status(400).json({
            error: "Limit must be between 1 and 50",
          });
        }

        if (
          !["unknown", "small", "upcoming", "well-known", "any"].includes(
            popularityLevel
          )
        ) {
          return res.status(400).json({
            error:
              "Popularity level must be one of: unknown, small, upcoming, well-known, any",
          });
        }

        // Try to get genre-specific suggestions
        let songs = await appleMusic.getGenreSuggestions(
          genre,
          Math.min(limit * 3, 50),
          storefront
        );

        if (!songs.length) {
          // Fallback to search
          songs = await appleMusic.searchSongs(
            `${genre} music`,
            Math.min(limit * 3, 50),
            storefront
          );
        }

        if (!songs.length) {
          return res.status(404).json({
            error: `No songs found for genre "${genre}". Try a different genre like rock, pop, jazz, electronic, hip hop, classical, country, blues, reggae, or folk.`,
            suggestions: [],
            total: 0,
          });
        }

        const filteredSuggestions = filterByPopularity(
          songs,
          popularityLevel,
          limit
        );

        const suggestions = filteredSuggestions.map((song: any) => ({
          id: song.id,
          name: song.attributes.name,
          artist: song.attributes.artistName,
          album: song.attributes.albumName,
          duration: appleMusic.formatDuration(song.attributes.durationInMillis),
          genre: song.attributes.genreNames.join(", "),
          releaseDate: song.attributes.releaseDate,
          artwork: song.attributes.artwork
            ? appleMusic.getArtworkUrl(song.attributes.artwork)
            : null,
          previewUrl: song.attributes.previews?.[0]?.url || null,
          appleMusicUrl: song.attributes.url || null,
        }));

        res.json({
          message: `Here are ${suggestions.length} great ${genre} songs for you!`,
          suggestions,
          total: songs.length,
          genre,
          popularityLevel,
          storefront,
        });
      } catch (error) {
        console.error("Apple Music genre suggestions error:", error);
        res.status(500).json({
          error: `Failed to find ${req.params.genre} music: ${
            error instanceof Error ? error.message : "Unknown error"
          }`,
          suggestions: [],
          total: 0,
        });
      }
    }
  );

  // Catalog endpoints
  router.get("/songs/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const storefront = (req.query.storefront as string) || "us";
      const include = req.query.include as string;

      const song = await appleMusic.getSong(id, storefront, include);

      const formattedSong = {
        id: song.id,
        name: song.attributes.name,
        artist: song.attributes.artistName,
        album: song.attributes.albumName,
        duration: appleMusic.formatDuration(song.attributes.durationInMillis),
        genre: song.attributes.genreNames.join(", "),
        releaseDate: song.attributes.releaseDate,
        artwork: song.attributes.artwork
          ? appleMusic.getArtworkUrl(song.attributes.artwork)
          : null,
        previewUrl: song.attributes.previews?.[0]?.url || null,
        appleMusicUrl: song.attributes.url || null,
        isrc: song.attributes.isrc || null,
        relationships: song.relationships,
      };

      res.json({
        message: "Song retrieved successfully",
        song: formattedSong,
      });
    } catch (error) {
      console.error("Apple Music get song error:", error);
      res.status(500).json({
        error: "Failed to get song",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  router.get("/artists/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const storefront = (req.query.storefront as string) || "us";
      const include = req.query.include as string;

      const artist = await appleMusic.getArtist(id, storefront, include);

      const formattedArtist = {
        id: artist.id,
        name: artist.attributes.name,
        genres: artist.attributes.genreNames,
        appleMusicUrl: artist.attributes.url || null,
        relationships: artist.relationships,
      };

      res.json({
        message: "Artist retrieved successfully",
        artist: formattedArtist,
      });
    } catch (error) {
      console.error("Apple Music get artist error:", error);
      res.status(500).json({
        error: "Failed to get artist",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Charts endpoint
  router.get("/charts", async (req: Request, res: Response) => {
    try {
      const storefront = (req.query.storefront as string) || "us";
      const types = (req.query.types as string) || "songs";
      const genre = req.query.genre as string;
      const limit = parseInt(req.query.limit as string) || 20;

      const charts = await appleMusic.getCharts(
        storefront,
        types,
        genre,
        limit
      );

      res.json({
        message: `Retrieved ${charts.length} charts`,
        charts,
        storefront,
        types,
        genre,
      });
    } catch (error) {
      console.error("Apple Music charts error:", error);
      res.status(500).json({
        error: "Failed to get charts",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Genres endpoint
  router.get("/genres", async (req: Request, res: Response) => {
    try {
      const storefront = (req.query.storefront as string) || "us";

      const genres = await appleMusic.getGenres(storefront);

      const formattedGenres = genres.map((genre) => ({
        id: genre.id,
        name: genre.attributes.name,
        parentId: genre.attributes.parentId,
        parentName: genre.attributes.parentName,
      }));

      res.json({
        message: `Found ${formattedGenres.length} genres`,
        genres: formattedGenres,
        storefront,
      });
    } catch (error) {
      console.error("Apple Music genres error:", error);
      res.status(500).json({
        error: "Failed to get genres",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // User library endpoints (require user token)
  router.get("/me/profile", async (req: Request, res: Response) => {
    try {
      const userToken = req.headers["music-user-token"] as string;

      if (!userToken) {
        return res.status(401).json({
          error: "Music-User-Token header is required for user library access",
        });
      }

      const profile = await appleMusic.getUserProfile(userToken);

      res.json({
        message: "User profile retrieved successfully",
        profile: {
          id: profile.id,
          handle: profile.attributes.handle,
        },
      });
    } catch (error) {
      console.error("Apple Music user profile error:", error);
      res.status(500).json({
        error: "Failed to get user profile",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  router.get("/me/library/playlists", async (req: Request, res: Response) => {
    try {
      const userToken = req.headers["music-user-token"] as string;

      if (!userToken) {
        return res.status(401).json({
          error: "Music-User-Token header is required for user library access",
        });
      }

      const limit = parseInt(req.query.limit as string) || 25;
      const offset = parseInt(req.query.offset as string) || 0;

      const playlists = await appleMusic.getUserLibraryPlaylists(userToken, {
        limit,
        offset,
      });

      const formattedPlaylists = playlists.map((playlist) => ({
        id: playlist.id,
        name: playlist.attributes.name,
        description: playlist.attributes.description?.standard || null,
        trackCount: playlist.attributes.trackCount,
        canEdit: playlist.attributes.canEdit,
        dateAdded: playlist.attributes.dateAdded,
        artwork: playlist.attributes.artwork
          ? appleMusic.getArtworkUrl(playlist.attributes.artwork)
          : null,
      }));

      res.json({
        message: `Found ${formattedPlaylists.length} playlists`,
        playlists: formattedPlaylists,
        total: formattedPlaylists.length,
      });
    } catch (error) {
      console.error("Apple Music user playlists error:", error);
      res.status(500).json({
        error: "Failed to get user playlists",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  router.get("/me/library/songs", async (req: Request, res: Response) => {
    try {
      const userToken = req.headers["music-user-token"] as string;

      if (!userToken) {
        return res.status(401).json({
          error: "Music-User-Token header is required for user library access",
        });
      }

      const limit = parseInt(req.query.limit as string) || 25;
      const offset = parseInt(req.query.offset as string) || 0;

      const songs = await appleMusic.getUserLibrarySongs(userToken, {
        limit,
        offset,
      });

      const formattedSongs = songs.map((song) => ({
        id: song.id,
        name: song.attributes.name,
        artist: song.attributes.artistName,
        album: song.attributes.albumName,
        duration: appleMusic.formatDuration(song.attributes.durationInMillis),
        genre: song.attributes.genreNames.join(", "),
        artwork: song.attributes.artwork
          ? appleMusic.getArtworkUrl(song.attributes.artwork)
          : null,
        catalogId: song.attributes.playParams?.catalogId || null,
      }));

      res.json({
        message: `Found ${formattedSongs.length} songs in library`,
        songs: formattedSongs,
        total: formattedSongs.length,
      });
    } catch (error) {
      console.error("Apple Music user songs error:", error);
      res.status(500).json({
        error: "Failed to get user library songs",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Playlist creation endpoint
  router.post("/me/library/playlists", async (req: Request, res: Response) => {
    try {
      const userToken = req.headers["music-user-token"] as string;

      if (!userToken) {
        return res.status(401).json({
          error: "Music-User-Token header is required for playlist creation",
        });
      }

      const { name, description, trackIds } = req.body;

      if (!name) {
        return res.status(400).json({ error: "Playlist name is required" });
      }

      const playlist = await appleMusic.createPlaylist(
        userToken,
        name,
        description,
        trackIds
      );

      const formattedPlaylist = {
        id: playlist.id,
        name: playlist.attributes.name,
        description: playlist.attributes.description?.standard || null,
        trackCount: playlist.attributes.trackCount,
        canEdit: playlist.attributes.canEdit,
        dateAdded: playlist.attributes.dateAdded,
        artwork: playlist.attributes.artwork
          ? appleMusic.getArtworkUrl(playlist.attributes.artwork)
          : null,
      };

      res.json({
        message: "Playlist created successfully",
        playlist: formattedPlaylist,
      });
    } catch (error) {
      console.error("Apple Music create playlist error:", error);
      res.status(500).json({
        error: "Failed to create playlist",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Add tracks to playlist endpoint
  router.post(
    "/me/library/playlists/:id/tracks",
    async (req: Request, res: Response) => {
      try {
        const userToken = req.headers["music-user-token"] as string;

        if (!userToken) {
          return res.status(401).json({
            error:
              "Music-User-Token header is required for playlist modification",
          });
        }

        const { id } = req.params;
        const { trackIds } = req.body;

        if (!trackIds || !Array.isArray(trackIds) || trackIds.length === 0) {
          return res.status(400).json({ error: "trackIds array is required" });
        }

        await appleMusic.addTracksToPlaylist(userToken, id, trackIds);

        res.json({
          message: `Successfully added ${trackIds.length} tracks to playlist`,
          success: true,
        });
      } catch (error) {
        console.error("Apple Music add tracks error:", error);
        res.status(500).json({
          error: "Failed to add tracks to playlist",
          message: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
  );

  // Recommendations endpoint
  router.get("/me/recommendations", async (req: Request, res: Response) => {
    try {
      const userToken = req.headers["music-user-token"] as string;

      if (!userToken) {
        return res.status(401).json({
          error: "Music-User-Token header is required for recommendations",
        });
      }

      const limit = parseInt(req.query.limit as string) || 10;

      const recommendations = await appleMusic.getRecommendations(
        userToken,
        limit
      );

      const formattedRecommendations = recommendations.map((rec) => ({
        id: rec.id,
        title: rec.attributes.title.stringForDisplay,
        reason: rec.attributes.reason.stringForDisplay,
        kind: rec.attributes.kind,
        nextUpdateDate: rec.attributes.nextUpdateDate,
        isGroupRecommendation: rec.attributes.isGroupRecommendation,
        contents: rec.relationships.contents.data,
      }));

      res.json({
        message: `Found ${formattedRecommendations.length} recommendations`,
        recommendations: formattedRecommendations,
        total: formattedRecommendations.length,
      });
    } catch (error) {
      console.error("Apple Music recommendations error:", error);
      res.status(500).json({
        error: "Failed to get recommendations",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Get user's Apple Music data
  router.get("/user-data/:userId", async (req: Request, res: Response) => {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    try {
      const { data: user, error } = await supabase
        .from("users")
        .select("apple_auth_token, apple_metadata, metadata")
        .eq("id", userId)
        .single();

      if (error && error.code !== "PGRST116") {
        throw error;
      }

      if (!user || !user.apple_auth_token) {
        return res.status(404).json({ 
          error: "Apple Music data not found for this user",
          hasAppleMusic: false 
        });
      }

      res.json({
        hasAppleMusic: true,
        apple_metadata: user.apple_metadata,
        sync_status: user.apple_metadata?.sync_info?.sync_status || "unknown",
        last_sync: user.apple_metadata?.sync_info?.last_sync || null,
        stats: {
          total_tracks: user.apple_metadata?.library_stats?.total_tracks || 0,
          total_playlists: user.apple_metadata?.library_stats?.total_playlists || 0,
          favorite_genres: Object.keys(user.apple_metadata?.library_stats?.favorite_genres || {}).length,
          top_artists: Object.keys(user.apple_metadata?.library_stats?.top_artists || {}).length,
        }
      });
    } catch (error) {
      console.error("Error fetching Apple Music user data:", error);
      res.status(500).json({
        error: "Failed to fetch Apple Music user data",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  // Disconnect Apple Music (clear user data)
  router.delete("/disconnect/:userId", async (req: Request, res: Response) => {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    try {
      // Clear Apple Music data from user record
      const { data: updatedUser, error: updateError } = await supabase
        .from("users")
        .update({ 
          apple_auth_token: null,
          apple_metadata: {}
        })
        .eq("id", userId)
        .select()
        .single();

      if (updateError) throw updateError;

      console.log(`🍎 Apple Music data cleared for user: ${userId}`);

      res.json({
        message: "Apple Music data disconnected successfully",
        user: updatedUser
      });
    } catch (error) {
      console.error("Error disconnecting Apple Music:", error);
      res.status(500).json({
        error: "Failed to disconnect Apple Music",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  return router;
}

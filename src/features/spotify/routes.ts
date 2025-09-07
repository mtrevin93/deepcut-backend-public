import { Router, Request, Response } from "express";
import { SpotifyService } from "./services.js";
import { SpotifyCredentials } from "./types.js";

// Helper function to filter tracks by popularity level
function filterByPopularity(
  tracks: any[],
  popularityLevel: string,
  limit: number
): any[] {
  if (popularityLevel === "any") {
    return tracks.slice(0, limit);
  }

  // Spotify popularity is a score from 0-100, not actual listen counts
  // We'll map our categories to popularity ranges
  let filteredTracks: any[] = [];

  switch (popularityLevel) {
    case "unknown":
      // Very low popularity (0-20) - underground/unknown artists
      filteredTracks = tracks.filter(
        (track) => track.popularity >= 0 && track.popularity <= 20
      );
      break;
    case "small":
      // Low popularity (21-40) - small/indie artists
      filteredTracks = tracks.filter(
        (track) => track.popularity >= 21 && track.popularity <= 40
      );
      break;
    case "upcoming":
      // Medium popularity (41-70) - upcoming artists
      filteredTracks = tracks.filter(
        (track) => track.popularity >= 41 && track.popularity <= 70
      );
      break;
    case "well-known":
      // High popularity (71-100) - well-known artists
      filteredTracks = tracks.filter(
        (track) => track.popularity >= 71 && track.popularity <= 100
      );
      break;
    default:
      filteredTracks = tracks;
  }

  // If we don't have enough tracks in the filtered category,
  // expand the range slightly to get more results
  if (filteredTracks.length < limit && popularityLevel !== "any") {
    const expandedTracks = tracks.filter((track) => {
      switch (popularityLevel) {
        case "unknown":
          return track.popularity >= 0 && track.popularity <= 30;
        case "small":
          return track.popularity >= 15 && track.popularity <= 50;
        case "upcoming":
          return track.popularity >= 35 && track.popularity <= 80;
        case "well-known":
          return track.popularity >= 60 && track.popularity <= 100;
        default:
          return true;
      }
    });

    if (expandedTracks.length > filteredTracks.length) {
      filteredTracks = expandedTracks;
    }
  }

  return filteredTracks.slice(0, limit);
}

export function createSpotifyRoutes(credentials: SpotifyCredentials): Router {
  const router = Router();
  const spotify = new SpotifyService(credentials);

  // Get Spotify client ID for frontend authentication
  router.get("/client-id", (req: Request, res: Response) => {
    if (!credentials.clientId) {
      return res
        .status(400)
        .json({ error: "Spotify client ID not configured" });
    }

    res.json({ clientId: credentials.clientId });
  });

  // Token exchange endpoint for PKCE flow
  router.post("/token", async (req: Request, res: Response) => {
    try {
      const { code, codeVerifier, redirectUri } = req.body;

      if (!code || !codeVerifier || !redirectUri) {
        return res.status(400).json({ error: "Missing required parameters" });
      }

      if (!credentials.clientId || !credentials.clientSecret) {
        return res
          .status(400)
          .json({ error: "Spotify credentials not configured" });
      }

      const tokenData = await spotify.exchangeCodeForToken(
        code,
        codeVerifier,
        redirectUri
      );

      res.json(tokenData);
    } catch (error) {
      console.error("Token exchange error:", error);

      if (
        error instanceof Error &&
        error.message.includes("Token exchange failed")
      ) {
        const statusMatch = error.message.match(/(\d{3})/);
        const status = statusMatch ? parseInt(statusMatch[1]) : 500;

        // Handle specific Spotify API errors
        if (error.message.includes("invalid_grant")) {
          return res.status(400).json({
            error: "Authorization code expired or already used",
            details:
              "Please try authenticating again. Authorization codes can only be used once.",
            code: "INVALID_GRANT",
          });
        }

        return res.status(status).json({
          error: "Token exchange failed",
          details: error.message,
        });
      }

      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Genre-based music suggestions endpoint
  router.get(
    "/suggestions/genre/:genre",
    async (req: Request, res: Response) => {
      try {
        const { genre } = req.params;
        const limit = parseInt(req.query.limit as string) || 10;
        const popularityLevel = (req.query.popularity as string) || "any";

        if (!genre) {
          return res.status(400).json({ error: "Genre parameter is required" });
        }

        if (limit < 1 || limit > 20) {
          return res.status(400).json({
            error: "Limit must be between 1 and 20",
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
            return res.status(404).json({
              error: `No songs found for genre "${genre}". Try a different genre like rock, pop, jazz, electronic, hip hop, classical, country, blues, reggae, or folk.`,
              suggestions: [],
              total: 0,
            });
          }

          const filteredSuggestions = filterByPopularity(
            broaderResults.tracks.items,
            popularityLevel,
            limit
          );

          const suggestions = filteredSuggestions.map((track: any) => ({
            id: track.id,
            name: track.name,
            artist: track.artists.map((a: any) => a.name).join(", "),
            album: track.album.name,
            duration: `${Math.floor(track.duration_ms / 60000)}:${String(
              Math.floor((track.duration_ms % 60000) / 1000)
            ).padStart(2, "0")}`,
            popularity: track.popularity,
            preview_url: track.preview_url,
            spotify_url: track.external_urls.spotify,
            explicit: track.explicit,
          }));

          return res.json({
            message: `Found ${suggestions.length} ${genre} songs for you!`,
            suggestions,
            total: broaderResults.tracks.total,
            genre,
            popularityLevel,
          });
        }

        const filteredSuggestions = filterByPopularity(
          results.tracks.items,
          popularityLevel,
          limit
        );

        const suggestions = filteredSuggestions.map((track: any) => ({
          id: track.id,
          name: track.name,
          artist: track.artists.map((a: any) => a.name).join(", "),
          album: track.album.name,
          duration: `${Math.floor(track.duration_ms / 60000)}:${String(
            Math.floor((track.duration_ms % 60000) / 1000)
          ).padStart(2, "0")}`,
          popularity: track.popularity,
          preview_url: track.preview_url,
          spotify_url: track.external_urls.spotify,
          explicit: track.explicit,
        }));

        res.json({
          message: `Here are ${suggestions.length} great ${genre} songs for you!`,
          suggestions,
          total: results.tracks.total,
          genre,
          popularityLevel,
        });
      } catch (error) {
        console.error("Genre suggestions error:", error);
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

  return router;
}

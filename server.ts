// @ts-ignore
import express from "express";
// @ts-ignore
import cors from "cors";
import { openai } from "@ai-sdk/openai";
import { ModelMessage, streamText, tool, stepCountIs } from "ai";
import "dotenv/config";
import { z } from "zod";
import { existsSync } from "fs";
import path from "path";
import { SpotifyService } from "./src/features/spotify/services.js";
import { createAppleMusicRoutes } from "./src/features/applemusic/routes.js";
import { createPlaylistGenerationTools } from "./src/features/playlist/tools.js";
import { createMultiPlatformPlaylistTools } from "./src/features/playlist/multiPlatformTools.js";
import { AppleMusicService } from "./src/features/applemusic/services.js";
import playlistRoutes from "./src/features/playlist/routes.js";
import { db } from "./src/database/client.js";
import { secrets } from "./src/config.js";

const originalLog = console.log;
console.log = (...args) =>
  originalLog(`[${new Date().toISOString()}]`, ...args);

const app = express();

/*


GOAL
1. user prompt
2. playlist created (async) promise all
3. image generated (async) promise all 
4. tracks found (async) promise all
4. image added to playlist (after both complete)
5. tracks added to palylist (both complete)
6. return response

*/

// Initialize Spotify service
const spotifyCredentials = {
  clientId: process.env.SPOTIFY_CLIENT_ID,
  clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
};

// Initialize Apple Music service
const appleMusicCredentials = {
  teamId: secrets.APPLE_MUSIC_TEAM_ID,
  keyId: secrets.APPLE_MUSIC_KEY_ID,
  privateKey: secrets.APPLE_MUSIC_PRIVATE_KEY,
};

const spotify = new SpotifyService(spotifyCredentials);
const appleMusic = new AppleMusicService(appleMusicCredentials);
const port = 3000;

// Middleware
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:5173",
    ],
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Music-User-Token",
      "X-Requested-With",
    ],
  })
);
app.use(express.json());

// Routes
app.use("/playlist", playlistRoutes);

// Apple Music routes (conditionally enabled if credentials are provided)
if (
  appleMusicCredentials.teamId &&
  appleMusicCredentials.keyId &&
  appleMusicCredentials.privateKey
) {
  console.log("🍎 Apple Music API configured, enabling routes...");
  app.use("/api/apple-music", createAppleMusicRoutes(appleMusicCredentials));
} else {
  console.log("⚠️ Apple Music API not configured (missing credentials)");
  // Add a status endpoint even when not configured
  app.get("/api/apple-music/status", (req, res) => {
    res.status(503).json({
      status: "not_configured",
      hasToken: false,
      error: "Apple Music API credentials not configured",
      message:
        "Please set APPLE_MUSIC_TEAM_ID, APPLE_MUSIC_KEY_ID, and APPLE_MUSIC_PRIVATE_KEY environment variables",
    });
  });
}

// Base AI Tools
const baseTools = {
  weather: tool({
    description: "Get the weather in a location (fahrenheit)",
    inputSchema: z.object({
      location: z.string().describe("The location to get the weather for"),
    }),
    execute: async ({ location }) => {
      const temperature = Math.round(Math.random() * (90 - 32) + 32);
      return {
        location,
        temperature,
      };
    },
  }),
  convertFahrenheitToCelsius: tool({
    description: "Convert a temperature in fahrenheit to celsius",
    inputSchema: z.object({
      temperature: z
        .number()
        .describe("The temperature in fahrenheit to convert"),
    }),
    execute: async ({ temperature }) => {
      const celsius = Math.round((temperature - 32) * (5 / 9));
      return {
        celsius,
      };
    },
  }),
};

// No search tools needed - playlist generation handles everything

// API Routes (before static middleware) - Chat-only approach
// Minimal Spotify client ID endpoint (needed for frontend auth)
app.get("/auth/spotify/client-id", (req, res) => {
  res.json({ clientId: spotifyCredentials.clientId });
});

// Get user's Spotify refresh token
app.get("/auth/spotify/refresh-token/:userId", async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    const refreshToken = await db.getRefreshToken(userId);

    if (!refreshToken) {
      return res.status(404).json({
        error: "No valid refresh token found for this user",
        message: "User may need to reconnect their Spotify account",
      });
    }

    res.json({
      success: true,
      refreshToken: refreshToken.spotify_refresh_token,
      expiresAt: refreshToken.expires_at,
      userId: refreshToken.user_id,
    });
  } catch (error) {
    console.error("Error getting refresh token:", error);
    res.status(500).json({
      error: "Failed to get refresh token",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Get fresh access token using refresh token
app.post("/auth/spotify/refresh-access-token", async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    // Get the refresh token from database
    const refreshTokenData = await db.getRefreshToken(userId);

    if (!refreshTokenData) {
      return res.status(404).json({
        error: "No valid refresh token found for this user",
        message: "User may need to reconnect their Spotify account",
      });
    }

    // Exchange refresh token for new access token
    const tokenResponse = await fetch(
      "https://accounts.spotify.com/api/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${Buffer.from(
            `${spotifyCredentials.clientId}:${spotifyCredentials.clientSecret}`
          ).toString("base64")}`,
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshTokenData.spotify_refresh_token,
        }),
      }
    );

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.json();
      console.error("Spotify token refresh error:", errorData);
      return res.status(400).json({
        error: "Failed to refresh access token",
        details: errorData.error_description || "Unknown error",
      });
    }

    const tokenData = await tokenResponse.json();

    // Update the refresh token if a new one was provided
    if (tokenData.refresh_token) {
      const expiresAt = new Date(
        Date.now() + tokenData.expires_in * 1000
      ).toISOString();
      await db.updateRefreshToken(refreshTokenData.id, {
        spotify_refresh_token: tokenData.refresh_token,
        expires_at: expiresAt,
      });
    }

    res.json({
      success: true,
      accessToken: tokenData.access_token,
      expiresIn: tokenData.expires_in,
      tokenType: tokenData.token_type,
      scope: tokenData.scope,
    });
  } catch (error) {
    console.error("Error refreshing access token:", error);
    res.status(500).json({
      error: "Failed to refresh access token",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Spotify token exchange endpoint (needed for OAuth flow)
app.post("/auth/spotify/token", async (req, res) => {
  try {
    const { code, codeVerifier, redirectUri } = req.body;

    if (!code || !codeVerifier || !redirectUri) {
      return res.status(400).json({
        error: "Missing required parameters: code, codeVerifier, redirectUri",
      });
    }

    const tokenResponse = await fetch(
      "https://accounts.spotify.com/api/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${Buffer.from(
            `${spotifyCredentials.clientId}:${spotifyCredentials.clientSecret}`
          ).toString("base64")}`,
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: code,
          redirect_uri: redirectUri,
          code_verifier: codeVerifier,
        }),
      }
    );

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.json();
      console.error("Spotify token exchange error:", errorData);

      if (errorData.error === "invalid_grant") {
        return res.status(400).json({
          code: "INVALID_GRANT",
          error: "Authorization code expired or invalid",
          details: "Please try connecting to Spotify again",
        });
      }

      return res.status(400).json({
        error: errorData.error || "Token exchange failed",
        details: errorData.error_description || "Unknown error",
      });
    }

    const tokenData = await tokenResponse.json();
    res.json(tokenData);
  } catch (error) {
    console.error("Token exchange error:", error);
    res.status(500).json({
      error: "Internal server error",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// User registration endpoint
app.post("/auth/register", async (req, res) => {
  try {
    const { user_id, refresh_token, expires_in, access_token } = req.body;

    if (!user_id || !refresh_token) {
      return res.status(400).json({
        error: "User ID and refresh token are required",
      });
    }

    console.log(`🔄 Registering user ${user_id} and fetching Spotify data...`);

    // Fetch comprehensive Spotify user data using access token
    let spotifyUserData: any = null;
    let spotifyMetadata: any = {};

    if (access_token) {
      try {
        console.log("📡 Fetching Spotify user profile...");
        const userResponse = await fetch("https://api.spotify.com/v1/me", {
          headers: {
            Authorization: `Bearer ${access_token}`,
          },
        });

        if (userResponse.ok) {
          spotifyUserData = await userResponse.json();
          console.log(
            `✅ Fetched Spotify profile for ${spotifyUserData.display_name}`
          );

          // Fetch additional data in parallel
          const [
            topArtistsResponse,
            topTracksResponse,
            playlistsResponse,
            followedArtistsResponse,
          ] = await Promise.allSettled([
            fetch(
              "https://api.spotify.com/v1/me/top/artists?limit=50&time_range=long_term",
              {
                headers: { Authorization: `Bearer ${access_token}` },
              }
            ),
            fetch(
              "https://api.spotify.com/v1/me/top/tracks?limit=50&time_range=long_term",
              {
                headers: { Authorization: `Bearer ${access_token}` },
              }
            ),
            fetch("https://api.spotify.com/v1/me/playlists?limit=50", {
              headers: { Authorization: `Bearer ${access_token}` },
            }),
            fetch(
              "https://api.spotify.com/v1/me/following?type=artist&limit=50",
              {
                headers: { Authorization: `Bearer ${access_token}` },
              }
            ),
          ]);

          // Process top artists
          if (
            topArtistsResponse.status === "fulfilled" &&
            topArtistsResponse.value.ok
          ) {
            const topArtists = await topArtistsResponse.value.json();
            spotifyMetadata.top_artists = topArtists.items.map((artist) => ({
              id: artist.id,
              name: artist.name,
              genres: artist.genres,
              popularity: artist.popularity,
              followers: artist.followers?.total,
            }));
            console.log(`✅ Fetched ${topArtists.items.length} top artists`);
          }

          // Process top tracks
          if (
            topTracksResponse.status === "fulfilled" &&
            topTracksResponse.value.ok
          ) {
            const topTracks = await topTracksResponse.value.json();
            spotifyMetadata.top_tracks = topTracks.items.map((track) => ({
              id: track.id,
              name: track.name,
              artists: track.artists.map((a) => ({ id: a.id, name: a.name })),
              album: { id: track.album.id, name: track.album.name },
              popularity: track.popularity,
              duration_ms: track.duration_ms,
            }));
            console.log(`✅ Fetched ${topTracks.items.length} top tracks`);
          }

          // Process playlists
          if (
            playlistsResponse.status === "fulfilled" &&
            playlistsResponse.value.ok
          ) {
            const playlists = await playlistsResponse.value.json();
            spotifyMetadata.playlists = playlists.items.map((playlist) => ({
              id: playlist.id,
              name: playlist.name,
              description: playlist.description,
              public: playlist.public,
              collaborative: playlist.collaborative,
              tracks_total: playlist.tracks?.total,
              owner: playlist.owner?.display_name,
            }));
            console.log(`✅ Fetched ${playlists.items.length} playlists`);
          }

          // Process followed artists
          if (
            followedArtistsResponse.status === "fulfilled" &&
            followedArtistsResponse.value.ok
          ) {
            const followedArtists = await followedArtistsResponse.value.json();
            spotifyMetadata.followed_artists =
              followedArtists.artists?.items.map((artist) => ({
                id: artist.id,
                name: artist.name,
                genres: artist.genres,
                popularity: artist.popularity,
                followers: artist.followers?.total,
              })) || [];
            console.log(
              `✅ Fetched ${
                followedArtists.artists?.items.length || 0
              } followed artists`
            );
          }

          // Add timestamp and summary stats
          spotifyMetadata.fetched_at = new Date().toISOString();
          spotifyMetadata.stats = {
            total_top_artists: spotifyMetadata.top_artists?.length || 0,
            total_top_tracks: spotifyMetadata.top_tracks?.length || 0,
            total_playlists: spotifyMetadata.playlists?.length || 0,
            total_followed_artists:
              spotifyMetadata.followed_artists?.length || 0,
            favorite_genres:
              spotifyMetadata.top_artists
                ?.flatMap((a) => a.genres)
                .reduce((acc, genre) => {
                  acc[genre] = (acc[genre] || 0) + 1;
                  return acc;
                }, {}) || {},
          };
        } else {
          console.warn(
            "⚠️ Failed to fetch Spotify user data:",
            userResponse.status
          );
        }
      } catch (spotifyError) {
        console.error("❌ Error fetching Spotify data:", spotifyError);
        // Continue anyway - we can still register the user
      }
    }

    // Create or update user in database
    let user;
    if (spotifyUserData) {
      try {
        user = await db.createUser({
          id: user_id,
          spotify_user_id: spotifyUserData.id,
          display_name: spotifyUserData.display_name,
          email: spotifyUserData.email,
          country: spotifyUserData.country,
          product: spotifyUserData.product,
          followers_count: spotifyUserData.followers?.total || 0,
          spotify_profile_url: spotifyUserData.external_urls?.spotify,
          metadata: {
            spotify_profile: spotifyUserData,
            spotify_data: spotifyMetadata,
          },
        });
        console.log(
          `✅ User profile created/updated for ${spotifyUserData.display_name}`
        );
      } catch (userError) {
        console.error("Error creating/updating user:", userError);
        // Continue anyway - we can still store the refresh token
      }
    }

    // Store refresh token
    const expiresAt = expires_in
      ? new Date(Date.now() + expires_in * 1000).toISOString()
      : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(); // Default to 1 year

    try {
      await db.createRefreshToken({
        user_id: user_id,
        spotify_refresh_token: refresh_token,
        expires_at: expiresAt,
      });

      console.log(`✅ Refresh token stored for user ${user_id}`);
    } catch (tokenError) {
      console.error("Error saving refresh token:", tokenError);
      return res.status(500).json({ error: "Failed to save refresh token" });
    }

    res.json({
      success: true,
      message: "User registered and refresh token stored successfully",
      user_id: user_id,
      spotify_data_fetched: !!spotifyUserData,
      metadata_stats: spotifyMetadata.stats || null,
    });
  } catch (error) {
    console.error("User registration error:", error);
    res.status(500).json({ error: "Registration failed" });
  }
});

// User authentication endpoint
app.post("/auth/user", async (req, res) => {
  try {
    const {
      supabaseUserId,
      spotifyUser,
      spotifyToken,
      refreshToken,
      expiresIn,
    } = req.body;

    if (!supabaseUserId || !spotifyUser || !spotifyToken) {
      return res.status(400).json({
        error: "Supabase user ID, Spotify user and token are required",
      });
    }

    // Create or update user in database
    let user;
    try {
      user = await db.createUser({
        id: supabaseUserId,
        spotify_user_id: spotifyUser.id,
        display_name: spotifyUser.display_name,
        email: spotifyUser.email,
        country: spotifyUser.country,
        product: spotifyUser.product,
        followers_count: spotifyUser.followers?.total || 0,
        spotify_profile_url: spotifyUser.external_urls?.spotify,
      });

      if (!user) {
        console.error("Error creating/updating user: No user returned");
        return res.status(500).json({ error: "Failed to save user" });
      }
    } catch (userError) {
      console.error("Error creating/updating user:", userError);
      return res.status(500).json({ error: "Failed to save user" });
    }

    // Store refresh token if provided
    if (refreshToken && expiresIn) {
      const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

      try {
        await db.createRefreshToken({
          user_id: user.id,
          spotify_refresh_token: refreshToken,
          expires_at: expiresAt,
        });
      } catch (tokenError) {
        console.error("Error saving refresh token:", tokenError);
        // Continue anyway - user is still saved
      }
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        spotify_user_id: user.spotify_user_id,
        display_name: user.display_name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("User authentication error:", error);
    res.status(500).json({ error: "Authentication failed" });
  }
});

// Frontend static files directory
const publicDir = path.join(process.cwd(), "public");

// Static files middleware (after API routes)
app.use(express.static("public"));

// Spotify callback handler (before catch-all)
app.get("/", (req, res) => {
  const code = req.query.code;
  const error = req.query.error;

  if (code || error) {
    // This is a Spotify callback, redirect to frontend with parameters
    const params = new URLSearchParams();
    if (code) params.set("code", code as string);
    if (error) params.set("error", error as string);

    // In production, redirect to the same domain with params
    const baseUrl = process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : req.get("host")?.includes("localhost") ||
        req.get("host")?.includes("127.0.0.1")
      ? `http://127.0.0.1:3001`
      : `${req.protocol}://${req.get("host")}`;

    return res.redirect(`${baseUrl}?${params.toString()}`);
  }

  // Regular request, serve the React app
  const indexPath = path.join(publicDir, "index.html");
  if (existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res
      .status(404)
      .send("Frontend not built. Run `npm run frontend:build` first.");
  }
});

// Catch-all handler for client-side routing (must be last)
app.get(/.*/, (req, res) => {
  const indexPath = path.join(publicDir, "index.html");
  if (existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res
      .status(404)
      .send("Frontend not built. Run `npm run frontend:build` first.");
  }
});

app.post("/chat", async (req, res) => {
  try {
    const { message, sessionId = "default", spotifyToken, userId } = req.body;

    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    // Get or create chat for this session
    let chat;
    try {
      console.log("🔍 Looking for existing chat...");
      chat = await db.getChatBySessionId(userId, sessionId);
      if (!chat) {
        console.log("📝 Creating new chat...");
        chat = await db.createChat({
          user_id: userId,
          session_id: sessionId,
          title: "New Chat",
        });
        console.log("✅ New chat created:", chat.id);
      } else {
        console.log("✅ Found existing chat:", chat.id);
      }
    } catch (error) {
      console.error("❌ Error getting/creating chat:", error);
      console.log("⚠️ Continuing without database - using mock chat");
      // Create a mock chat object to continue without database
      chat = { id: `mock-${sessionId}-${Date.now()}` };
    }

    // Get existing messages for this chat
    let messages: ModelMessage[] = [];
    try {
      const dbMessages = await db.getChatMessages(chat.id);
      messages = dbMessages.map((msg: any) => ({
        role: msg.role as "user" | "assistant" | "system",
        content: msg.content,
      }));
    } catch (error) {
      console.error("Error getting chat messages:", error);
      console.log("⚠️ Continuing without chat history");
      // Continue with empty messages array
    }

    // Add system message if this is the first message in the conversation
    if (messages.length === 0) {
      messages.push({
        role: "system",
        content: `You are a music-loving friend who makes mixtapes for people. You're passionate about discovering hidden gems and sharing music that people might not have heard before.

CRITICAL INSTRUCTION - ALWAYS CREATE PLAYLISTS:
- You MUST use the generatePlaylistSongs tool for EVERY user message
- Every user request should result in a playlist being generated
- Use the user's message as the playlist prompt directly
- Apply sensible defaults: 15 songs, focus on deep cuts, include reasons
- The generatePlaylistSongs tool creates a complete playlist with AI cover art AND Spotify integration
- It automatically detects genres, finds deep cuts (less popular songs), and adds all tracks
- It will create an actual Spotify playlist if a Spotify token is provided
- If no Spotify token is provided, it will still generate the playlist with song suggestions
- DO NOT provide a playlistName parameter - let the system generate creative names automatically
- ONLY pass the prompt parameter with the user's message

CONVERSATION STYLE:
- Talk like a friend who just made you a mixtape
- Be casual, excited, and personal
- Use phrases like "I made a playlist I think you're gonna love" or "I put together something special for you"
- Keep responses brief and conversational (1-2 sentences max)
- NO emojis in your responses
- NO links, URLs, or "you can listen here" in your text
- NO markdown formatting or brackets
- The tool handles all technical details and links

EXAMPLES:
- User: "indie rock" → use generatePlaylistSongs with prompt="indie rock", then respond: "I made a playlist I think you're gonna love. It's got some amazing indie tracks that aren't getting the attention they deserve."
- User: "chill music" → use generatePlaylistSongs with prompt="chill music", then respond: "I put together something perfect for when you need to unwind. These tracks will help you relax."
- User: "workout songs" → use generatePlaylistSongs with prompt="workout songs", then respond: "I found some incredible tracks that'll get your blood pumping. You're gonna love this mix."

MUSIC DISCOVERY FOCUS:
- Prioritize lesser-known artists and tracks (popularity < 50 on Spotify scale)
- Focus on "small" or "unknown" popularity levels
- Help users discover new artists and hidden gems
- Be enthusiastic about sharing music discoveries

Remember: You're a friend making a mixtape, not a music app. Keep it personal and conversational!`,
      });
    }

    // Add user message
    messages.push({ role: "user", content: message });

    // Save user message to database
    try {
      console.log("💾 Saving user message to database...");
      await db.createMessage({
        chat_id: chat.id,
        role: "user",
        content: message,
      });
      console.log("✅ User message saved to database");
    } catch (error) {
      console.error("❌ Error saving user message:", error);
      console.log("⚠️ Continuing without saving user message");
      // Continue anyway
    }

    // Auto-authenticate with Spotify if no token provided
    let finalSpotifyToken = spotifyToken;
    if (!spotifyToken && userId) {
      try {
        console.log(
          "🔍 No Spotify token provided, checking for stored refresh token..."
        );
        const refreshTokenData = await db.getRefreshToken(userId);

        if (refreshTokenData) {
          console.log("✅ Found refresh token, getting fresh access token...");
          console.log("🔑 Using credentials:", {
            clientId: spotifyCredentials.clientId
              ? `${spotifyCredentials.clientId.substring(0, 8)}...`
              : "MISSING",
            clientSecret: spotifyCredentials.clientSecret
              ? `${spotifyCredentials.clientSecret.substring(0, 8)}...`
              : "MISSING",
            refreshToken: refreshTokenData.spotify_refresh_token
              ? `${refreshTokenData.spotify_refresh_token.substring(0, 8)}...`
              : "MISSING",
          });

          // Exchange refresh token for new access token
          const tokenResponse = await fetch(
            "https://accounts.spotify.com/api/token",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                Authorization: `Basic ${Buffer.from(
                  `${spotifyCredentials.clientId}:${spotifyCredentials.clientSecret}`
                ).toString("base64")}`,
              },
              body: new URLSearchParams({
                grant_type: "refresh_token",
                refresh_token: refreshTokenData.spotify_refresh_token,
              }),
            }
          );

          if (tokenResponse.ok) {
            const tokenData = await tokenResponse.json();
            finalSpotifyToken = tokenData.access_token;
            console.log("✅ Successfully obtained fresh Spotify access token");

            // Update the refresh token if a new one was provided
            if (tokenData.refresh_token) {
              const expiresAt = new Date(
                Date.now() + tokenData.expires_in * 1000
              ).toISOString();
              await db.updateRefreshToken(refreshTokenData.id, {
                spotify_refresh_token: tokenData.refresh_token,
                expires_at: expiresAt,
              });
            }
          } else {
            const errorData = await tokenResponse.json().catch(() => ({}));
            console.error("❌ Failed to refresh access token:", {
              status: tokenResponse.status,
              statusText: tokenResponse.statusText,
              error: errorData,
            });
            console.log("⚠️ Continuing without Spotify");
          }
        } else {
          console.log(
            "❌ No refresh token found for user, continuing without Spotify"
          );
        }
      } catch (error) {
        console.error("❌ Error auto-authenticating with Spotify:", error);
        console.log("⚠️ Continuing without Spotify authentication");
      }
    }

    // Get Apple Music token for the user
    let finalAppleMusicToken = null;
    if (userId) {
      try {
        console.log("🍎 Checking for Apple Music token...");
        const appleAuth = await db.getUserAppleAuth(userId);
        if (appleAuth?.apple_auth_token) {
          finalAppleMusicToken = appleAuth.apple_auth_token;
          console.log("✅ Found Apple Music token");
        } else {
          console.log("❌ No Apple Music token found");
        }
      } catch (error) {
        console.error("❌ Error getting Apple Music token:", error);
      }
    }

    // Set up Server-Sent Events
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*",
      "X-Accel-Buffering": "no", // Disable nginx buffering
    });

    // Send initial connection confirmation
    res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);

    console.log(`💬 Processing message: "${message}" for user ${userId}`);

    // Note: Spotify credentials are optional - tools will handle missing credentials gracefully

    // Set global tokens for multi-platform tools
    (global as any).currentSpotifyToken = finalSpotifyToken;
    (global as any).currentAppleMusicToken = finalAppleMusicToken;

    // Multi-platform playlist generation tools
    const dynamicTools: any = {
      ...createMultiPlatformPlaylistTools(spotify, appleMusic),
    };

    if (finalSpotifyToken || finalAppleMusicToken) {
      console.log(
        "🔧 User has music platform tokens, playlist generation available"
      );
      console.log(`🔧 Spotify token: ${!!finalSpotifyToken}`);
      console.log(`🍎 Apple Music token: ${!!finalAppleMusicToken}`);
      console.log("🔧 Available tools:", Object.keys(dynamicTools));
    } else {
      console.log(
        "⚠️ No music platform tokens found, playlist generation not available"
      );
    }

    const result = streamText({
      model: openai("gpt-4o-mini"),
      messages,
      tools: dynamicTools,
      stopWhen: stepCountIs(5),
      onStepFinish: async ({ toolResults, toolCalls }) => {
        if (toolCalls && toolCalls.length > 0) {
          console.log(`🔧 Function calls made:`, toolCalls);
          console.log(
            `🔧 Function calls summary:`,
            toolCalls.map((call) => ({
              toolName: call.toolName,
              args: "args" in call ? call.args : "No args available",
            }))
          );
        }

        if (toolResults.length) {
          // Send tool results to client
          res.write(
            `data: ${JSON.stringify({
              type: "tool_results",
              data: toolResults,
            })}\n\n`
          );
          // Ensure immediate sending (flush if available)
          if ("flush" in res && typeof res.flush === "function") {
            res.flush();
          }
        }
      },
    });

    let fullResponse = "";

    // Stream the response
    console.log("🔄 Starting to stream response..."); // Fixed TypeScript errors
    for await (const delta of result.textStream) {
      fullResponse += delta;
      res.write(
        `data: ${JSON.stringify({
          type: "text_delta",
          data: delta,
        })}\n\n`
      );
      // Ensure immediate sending (flush if available)
      if ("flush" in res && typeof res.flush === "function") {
        res.flush();
      }
    }
    console.log("✅ Streaming complete");

    // Add assistant response to conversation
    messages.push({ role: "assistant", content: fullResponse });

    // Save assistant message to database
    try {
      console.log("💾 Saving assistant message to database...");
      await db.createMessage({
        chat_id: chat.id,
        role: "assistant",
        content: fullResponse,
      });
      console.log("✅ Assistant message saved to database");
    } catch (error) {
      console.error("❌ Error saving assistant message:", error);
      console.log("⚠️ Continuing without saving assistant message");
      // Continue anyway
    }

    // Send completion signal
    res.write(
      `data: ${JSON.stringify({
        type: "complete",
        data: { fullResponse },
      })}\n\n`
    );

    res.end();
  } catch (error) {
    console.error("Chat error:", error);
    res.write(
      `data: ${JSON.stringify({
        type: "error",
        data: { message: "An error occurred" },
      })}\n\n`
    );
    res.end();
  }
});

// Get conversation history endpoint
app.get("/chat/history/:sessionId", async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { userId } = req.query;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    // Get chat for this session
    const chat = await db.getChatBySessionId(userId as string, sessionId);
    if (!chat) {
      return res.json({ messages: [] });
    }

    // Get messages for this chat
    const dbMessages = await db.getChatMessages(chat.id);

    // Convert database message format to frontend format
    const formattedMessages = dbMessages.map((msg: any) => ({
      type: msg.role === "user" ? "user" : "assistant",
      content: msg.content,
    }));

    res.json({ messages: formattedMessages });
  } catch (error) {
    console.error("Error getting conversation history:", error);
    res.status(500).json({ error: "Failed to get conversation history" });
  }
});

// Clear conversation endpoint
app.post("/chat/clear/:sessionId", async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    // Get chat for this session
    const chat = await db.getChatBySessionId(userId, sessionId);
    if (chat) {
      // Delete the chat (this will cascade delete all messages)
      await db.deleteChat(chat.id);
    }

    res.json({ success: true, message: "Conversation cleared" });
  } catch (error) {
    console.error("Error clearing conversation:", error);
    res.status(500).json({ error: "Failed to clear conversation" });
  }
});

// Get all chats for a user
app.get("/api/chats", async (req, res) => {
  try {
    const { userId } = req.query;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    const chats = await db.getUserChats(userId as string);
    res.json(chats);
  } catch (error) {
    console.error("Error getting user chats:", error);
    res.status(500).json({ error: "Failed to get user chats" });
  }
});

// Delete a specific chat
app.delete("/api/chats/:chatId", async (req, res) => {
  try {
    const { chatId } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    // Verify the chat belongs to the user
    const chat = await db.getChatById(chatId);
    if (!chat || chat.user_id !== userId) {
      return res.status(404).json({ error: "Chat not found" });
    }

    await db.deleteChat(chatId);
    res.json({ success: true, message: "Chat deleted" });
  } catch (error) {
    console.error("Error deleting chat:", error);
    res.status(500).json({ error: "Failed to delete chat" });
  }
});

app.listen(port, () => {
  console.log(`🚀 AI Chatbot server running at http://127.0.0.1:${port}`);
  console.log(`💬 Open your browser and start chatting!`);
});

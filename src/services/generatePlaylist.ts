import { PlaylistGenerationService } from "../features/playlist/services.js";
import { MultiPlatformPlaylistService } from "./spotifyPlaylistService.js";

export interface PlaylistGenerationRequest {
  prompt: string;
  ownerId?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  songCount?: number;
  includeReasons?: boolean;
  focusOnDeepCuts?: boolean;
  createPlaylists?: boolean;
}

export interface PlaylistGenerationResult {
  success: boolean;
  result: {
    message?: string;
    playlists?: any[];
    songs: any[];
    notFoundSongs?: any[];
    modelUsed?: string;
    parameters?: any;
    playlistGeneration?: any;
    playlistName?: string;
    description?: string;
    totalSongs?: number;
    genres?: string[];
    moods?: string[];
  };
}

/**
 * Shared playlist generation and creation service
 * This handles the complete flow from prompt to created playlists on multiple platforms
 */
export async function generateAndCreatePlaylist({
  prompt,
  ownerId,
  model = "gpt-4o",
  temperature = 0.8,
  maxTokens = 2000,
  topP = 0.9,
  frequencyPenalty = 0,
  presencePenalty = 0,
  songCount = 15,
  includeReasons = true,
  focusOnDeepCuts = true,
  createPlaylists = true,
}: PlaylistGenerationRequest): Promise<PlaylistGenerationResult> {
  console.log(`🎵 Generating playlist for prompt: "${prompt}"`);

  // Step 1: Generate AI playlist
  const playlistService = new PlaylistGenerationService();
  const result = await playlistService.generatePlaylist({
    prompt,
    songCount,
    includeReasons,
    focusOnDeepCuts,
    parameters: {
      model,
      temperature,
      maxTokens,
      topP,
      frequencyPenalty,
      presencePenalty,
    },
  });

  console.log(
    `✅ Generated "${result.playlistName}" with ${result.songs.length} songs`
  );

  // Step 2: Create playlists on platforms if requested and owner is provided
  if (createPlaylists && ownerId) {
    const { db } = await import("../database/client.js");

    // Get owner's tokens
    console.log(`🔑 Fetching tokens for owner: ${ownerId}`);
    const [ownerRefreshToken, ownerAppleAuth] = await Promise.all([
      db.getRefreshToken(ownerId).catch(() => null),
      db.getUserAppleAuth(ownerId).catch(() => null),
    ]);

    console.log(`🔑 Spotify token available: ${!!ownerRefreshToken}`);
    console.log(
      `🍎 Apple Music token available: ${!!ownerAppleAuth?.apple_auth_token}`
    );

    if (ownerRefreshToken || ownerAppleAuth?.apple_auth_token) {
      // Import services
      const { SpotifyService } = await import(
        "../features/spotify/services.js"
      );
      const { AppleMusicService } = await import(
        "../features/applemusic/services.js"
      );
      const { secrets } = await import("../config.js");

        const spotifyCredentials = {
          clientId: process.env.SPOTIFY_CLIENT_ID,
          clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
        };
      const appleMusicCredentials = {
        teamId: secrets.APPLE_MUSIC_TEAM_ID,
        keyId: secrets.APPLE_MUSIC_KEY_ID,
        privateKey: secrets.APPLE_MUSIC_PRIVATE_KEY,
      };

      const spotify = new SpotifyService(spotifyCredentials);
      const appleMusic = new AppleMusicService(appleMusicCredentials);
      const multiPlatformService = new MultiPlatformPlaylistService(
        spotify,
        appleMusic
      );

      // Get access tokens
      let spotifyToken: string | null = null;
      if (ownerRefreshToken) {
        try {
          console.log(`🔄 Getting fresh Spotify access token...`);
          const tokenResponse = await spotify.refreshUserToken(
            ownerRefreshToken.spotify_refresh_token
          );
          spotifyToken = tokenResponse.access_token;
          console.log(`✅ Got fresh Spotify access token`);
        } catch (error) {
          console.log(`⚠️ Failed to refresh Spotify token: ${error}`);
        }
      }

      const appleMusicToken = ownerAppleAuth?.apple_auth_token || null;

      if (spotifyToken || appleMusicToken) {
        console.log(`🎵 Creating playlists on available platforms...`);

        const playlistResult =
          await multiPlatformService.createPlaylistsOnMultiplePlatforms({
            name: result.playlistName,
            description:
              result.description || `AI-generated playlist: ${prompt}`,
            isPublic: true,
            songs: result.songs,
            generateCoverArt: false,
            platforms: {
              spotify: spotifyToken
                ? { enabled: true, userToken: spotifyToken }
                : undefined,
              appleMusic: appleMusicToken
                ? { enabled: true, userToken: appleMusicToken }
                : undefined,
            },
          });

        // Build response with platform results
        const messages: string[] = [];
        const playlists: any[] = [];

        if (
          playlistResult.spotify?.success &&
          playlistResult.spotify.playlist
        ) {
          messages.push(
            `✅ Spotify: Created "${playlistResult.spotify.playlist.name}" with ${playlistResult.spotify.playlist.tracks_added} tracks`
          );
          playlists.push({
            platform: "spotify",
            ...playlistResult.spotify.playlist,
          });
        } else if (playlistResult.spotify?.error) {
          messages.push(`❌ Spotify: ${playlistResult.spotify.error}`);
        }

        if (
          playlistResult.appleMusic?.success &&
          playlistResult.appleMusic.playlist
        ) {
          messages.push(
            `✅ Apple Music: Created "${playlistResult.appleMusic.playlist.name}" with ${playlistResult.appleMusic.playlist.trackCount} tracks`
          );
          playlists.push({
            platform: "apple_music",
            ...playlistResult.appleMusic.playlist,
            apple_music_url: `https://music.apple.com/library/playlist/${playlistResult.appleMusic.playlist.id}`,
          });
        } else if (playlistResult.appleMusic?.error) {
          messages.push(`❌ Apple Music: ${playlistResult.appleMusic.error}`);
        }

        return {
          success: true,
          result: {
            message: `🎉 Created "${result.playlistName}" on ${
              playlists.length
            } platform(s)! ${messages.join(" ")}`,
            playlists,
            songs: result.songs,
            notFoundSongs:
              playlistResult.spotify?.notFoundSongs ||
              playlistResult.appleMusic?.notFoundSongs ||
              [],
            modelUsed: result.modelUsed,
            parameters: result.parameters,
            playlistGeneration: result,
          },
        };
      } else {
        console.log(`⚠️ No platform tokens available`);
      }
    } else {
      console.log(`⚠️ No platform connections found for owner ${ownerId}`);
    }
  }

  // Return just the generated playlist if no platform creation was requested/possible
  return {
    success: true,
    result,
  };
}

import { tool } from "ai";
import { z } from "zod";
import { MultiPlatformPlaylistService } from "../../services/spotifyPlaylistService.js";
import { SpotifyService } from "../spotify/services.js";
import { AppleMusicService } from "../applemusic/services.js";

export function createMultiPlatformPlaylistTools(
  spotify: SpotifyService,
  appleMusic: AppleMusicService
) {
  return {
    createMultiPlatformPlaylist: tool({
      description:
        "Create playlists simultaneously on Spotify and Apple Music using AI-generated songs. This is the PRIMARY tool for playlist creation - it automatically generates creative song suggestions, searches both platforms, and creates playlists on whichever platforms the user has connected.",
      inputSchema: z.object({
        userPrompt: z
          .string()
          .describe(
            "The user's request for a playlist (e.g., 'death metal', 'chill indie for rainy days', 'aggressive punk for working out')"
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
        songCount: z
          .number()
          .min(5)
          .max(50)
          .default(15)
          .describe("Number of songs to generate"),
        generateCoverArt: z
          .boolean()
          .default(false)
          .describe("Whether to generate AI cover art (Spotify only)"),
      }),
      execute: async ({
        userPrompt,
        playlistName,
        description,
        songCount = 15,
        generateCoverArt = false,
      }) => {
        console.log(
          `🎵 Creating multi-platform playlist: "${
            playlistName || "AI Generated"
          }"`
        );
        console.log(`🎯 User prompt: "${userPrompt}"`);

        try {
          // Step 1: Generate AI songs using the existing playlist generation service
          const { PlaylistGenerationService } = await import("./services.js");
          const playlistService = new PlaylistGenerationService();

          console.log(
            `🤖 Generating ${songCount} AI songs for prompt: "${userPrompt}"`
          );
          const result = await playlistService.generatePlaylist({
            prompt: userPrompt,
            songCount,
            includeReasons: true,
            focusOnDeepCuts: true,
            parameters: {} as any,
          });

          console.log(
            `✅ Generated ${result.songs.length} songs for playlist: "${result.playlistName}"`
          );

          // Step 2: Get user tokens from the request context
          // Note: In a real implementation, you'd get these from the user's session/database
          const spotifyToken = (global as any).currentSpotifyToken;
          const appleMusicToken = (global as any).currentAppleMusicToken;

          console.log(`🔑 Spotify token available: ${!!spotifyToken}`);
          console.log(`🍎 Apple Music token available: ${!!appleMusicToken}`);

          if (!spotifyToken && !appleMusicToken) {
            return {
              success: false,
              error:
                "No music platform tokens available. Please connect to Spotify or Apple Music first.",
            };
          }

          // Step 3: Create playlists on available platforms simultaneously
          const multiPlatformService = new MultiPlatformPlaylistService(
            spotify,
            appleMusic
          );

          const finalPlaylistName = playlistName || result.playlistName;
          const finalDescription = description || result.description;

          const playlistResult =
            await multiPlatformService.createPlaylistsOnMultiplePlatforms({
              name: finalPlaylistName,
              description: finalDescription,
              songs: result.songs,
              generateCoverArt,
              platforms: {
                spotify: spotifyToken
                  ? { enabled: true, userToken: spotifyToken }
                  : undefined,
                appleMusic: appleMusicToken
                  ? { enabled: true, userToken: appleMusicToken }
                  : undefined,
              },
            });

          // Step 4: Build comprehensive response
          const messages = [];
          const playlists = [];

          if (playlistResult.spotify?.success) {
            messages.push(
              `✅ Spotify: Created "${playlistResult.spotify.playlist?.name}" with ${playlistResult.spotify.playlist?.tracks_added} tracks`
            );
            playlists.push({
              platform: "spotify",
              ...playlistResult.spotify.playlist,
              tracks: playlistResult.spotify.tracks,
              notFoundSongs: playlistResult.spotify.notFoundSongs,
            });
          } else if (playlistResult.spotify?.error) {
            messages.push(`❌ Spotify: ${playlistResult.spotify.error}`);
          }

          if (playlistResult.appleMusic?.success) {
            messages.push(
              `✅ Apple Music: Created "${playlistResult.appleMusic.playlist?.name}" with ${playlistResult.appleMusic.playlist?.trackCount} tracks`
            );
            playlists.push({
              platform: "apple_music",
              ...playlistResult.appleMusic.playlist,
              tracks: playlistResult.appleMusic.tracks,
              notFoundSongs: playlistResult.appleMusic.notFoundSongs,
            });
          } else if (playlistResult.appleMusic?.error) {
            messages.push(`❌ Apple Music: ${playlistResult.appleMusic.error}`);
          }

          return {
            success: playlistResult.success,
            message: `🎵 Created "${finalPlaylistName}" on ${
              playlists.length
            } platform(s)! ${messages.join(" ")}`,
            playlists,
            originalSongs: result.songs,
            modelUsed: result.modelUsed,
            parameters: result.parameters,
          };
        } catch (error) {
          console.error("❌ Multi-platform playlist creation failed:", error);
          return {
            success: false,
            error: `Failed to create playlist: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          };
        }
      },
    }),
  };
}

/**
 * Multi-Platform Playlist Service
 *
 * This service consolidates playlist creation across Spotify and Apple Music platforms.
 * It uses Promise.all to create playlists simultaneously on both platforms, with proper
 * error handling so that if one platform fails, the other can still succeed.
 *
 * Usage Example:
 * ```typescript
 * const multiPlatformService = new MultiPlatformPlaylistService(spotifyService, appleMusicService);
 *
 * const result = await multiPlatformService.createPlaylistsOnMultiplePlatforms({
 *   name: "My Awesome Playlist",
 *   description: "AI-generated deep cuts",
 *   songs: aiGeneratedSongs,
 *   platforms: {
 *     spotify: { enabled: true, userToken: spotifyToken },
 *     appleMusic: { enabled: true, userToken: appleMusicToken }
 *   }
 * });
 *
 * // Check results
 * if (result.spotify?.success) {
 *   console.log(`Spotify playlist created: ${result.spotify.playlist?.spotify_url}`);
 * }
 * if (result.appleMusic?.success) {
 *   console.log(`Apple Music playlist created: ${result.appleMusic.playlist?.id}`);
 * }
 * ```
 */

import { SpotifyService } from "../features/spotify/services.js";
import { AppleMusicService } from "../features/applemusic/services.js";
import { imageService } from "./imageGeneration.js";

export interface MultiPlatformPlaylistCreationOptions {
  name: string;
  description?: string;
  isPublic?: boolean;
  songs: Array<{ title: string; artist: string; [key: string]: any }>; // AI-generated songs
  generateCoverArt?: boolean;
  coverArtPrompt?: string;
  platforms?: {
    spotify?: {
      enabled: boolean;
      userToken: string;
    };
    appleMusic?: {
      enabled: boolean;
      userToken: string;
    };
  };
}

export interface MultiPlatformPlaylistCreationResult {
  success: boolean;
  spotify?: {
    success: boolean;
    playlist?: {
      id: string;
      name: string;
      description: string;
      public: boolean;
      spotify_url: string;
      tracks_added: number;
      cover_art?: string;
    };
    tracks?: Array<{
      name: string;
      artist: string;
      album: string;
      popularity: number;
      spotify_url: string;
      uri: string;
      id: string;
      preview_url?: string;
      originalSuggestion?: any;
    }>;
    notFoundSongs?: any[];
    error?: string;
  };
  appleMusic?: {
    success: boolean;
    playlist?: {
      id: string;
      name: string;
      description?: string;
      trackCount: number;
      canEdit: boolean;
      dateAdded: string;
      artwork?: string;
    };
    tracks?: Array<{
      name: string;
      artist: string;
      album: string;
      genre: string;
      releaseDate: string;
      artwork?: string;
      previewUrl?: string;
      appleMusicUrl?: string;
      originalSuggestion?: any;
    }>;
    notFoundSongs?: any[];
    error?: string;
  };
  overallError?: string;
}

// Keep original interfaces for backward compatibility
export interface SpotifyPlaylistCreationOptions {
  name: string;
  description?: string;
  isPublic?: boolean;
  tracks: any[]; // Array of track objects from Spotify API
  generateCoverArt?: boolean;
  coverArtPrompt?: string;
}

export interface SpotifyPlaylistCreationResult {
  success: boolean;
  playlist?: {
    id: string;
    name: string;
    description: string;
    public: boolean;
    spotify_url: string;
    tracks_added: number;
    cover_art?: string;
  };
  tracks?: Array<{
    name: string;
    artist: string;
    album: string;
    popularity: number;
    spotify_url: string;
    uri: string;
    id: string;
    preview_url?: string;
    originalSuggestion?: any;
  }>;
  error?: string;
}

export class MultiPlatformPlaylistService {
  constructor(
    private spotify: SpotifyService,
    private appleMusic: AppleMusicService
  ) {}

  /**
   * Creates playlists on multiple platforms simultaneously using Promise.all
   * If one platform fails, the other can still succeed
   */
  async createPlaylistsOnMultiplePlatforms(
    options: MultiPlatformPlaylistCreationOptions
  ): Promise<MultiPlatformPlaylistCreationResult> {
    const {
      name,
      description,
      isPublic = true,
      songs,
      generateCoverArt = false,
      coverArtPrompt,
      platforms = {},
    } = options;

    console.log(`🎵 Creating playlists on multiple platforms: "${name}"`);

    // Prepare promises for each enabled platform
    const promises: Promise<any>[] = [];
    const platformKeys: string[] = [];

    // Spotify playlist creation
    if (platforms.spotify?.enabled && platforms.spotify.userToken) {
      promises.push(
        this.createSpotifyPlaylistFromSongs(
          platforms.spotify.userToken,
          name,
          songs,
          {
            description,
            isPublic,
            generateCoverArt,
            coverArtPrompt,
          }
        ).catch((error) => ({
          success: false,
          error: error.message || "Spotify playlist creation failed",
        }))
      );
      platformKeys.push("spotify");
    }

    // Apple Music playlist creation
    if (platforms.appleMusic?.enabled && platforms.appleMusic.userToken) {
      promises.push(
        this.createAppleMusicPlaylistFromSongs(
          platforms.appleMusic.userToken,
          name,
          songs,
          {
            description,
            isPublic,
            generateCoverArt,
            coverArtPrompt,
          }
        ).catch((error) => ({
          success: false,
          error: error.message || "Apple Music playlist creation failed",
        }))
      );
      platformKeys.push("appleMusic");
    }

    if (promises.length === 0) {
      return {
        success: false,
        overallError: "No platforms enabled for playlist creation",
      };
    }

    // Execute all playlist creations in parallel
    console.log(
      `🚀 Creating playlists on ${promises.length} platforms simultaneously...`
    );
    const results = await Promise.all(promises);

    // Build the result object
    const result: MultiPlatformPlaylistCreationResult = {
      success: results.some((r) => r.success),
    };

    // Map results back to their platforms
    platformKeys.forEach((platform, index) => {
      if (platform === "spotify") {
        result.spotify = results[index];
      } else if (platform === "appleMusic") {
        result.appleMusic = results[index];
      }
    });

    const successCount = results.filter((r) => r.success).length;
    console.log(
      `✅ Successfully created playlists on ${successCount}/${promises.length} platforms`
    );

    return result;
  }

  /**
   * Creates a Spotify playlist from AI-generated songs
   */
  private async createSpotifyPlaylistFromSongs(
    userToken: string,
    playlistName: string,
    songs: Array<{ title: string; artist: string; [key: string]: any }>,
    options: {
      description?: string;
      isPublic?: boolean;
      generateCoverArt?: boolean;
      coverArtPrompt?: string;
    }
  ) {
    console.log(`🔍 Searching Spotify for ${songs.length} songs...`);

    const foundTracks: any[] = [];
    const notFoundSongs: any[] = [];

    // Search for each song on Spotify
    for (const song of songs) {
      try {
        const searchQuery = `${song.title} ${song.artist}`;
        console.log(`🔍 Searching Spotify: "${searchQuery}"`);

        const searchResults = await this.spotify.searchTracks(searchQuery, 1);

        if (
          searchResults.tracks?.items &&
          searchResults.tracks.items.length > 0
        ) {
          const track = searchResults.tracks.items[0];
          foundTracks.push({
            ...track,
            originalSong: song,
          });
          console.log(
            `✅ Found on Spotify: "${track.name}" by ${track.artists[0]?.name}`
          );
        } else {
          notFoundSongs.push(song);
          console.log(
            `❌ Not found on Spotify: "${song.title}" by ${song.artist}`
          );
        }
      } catch (searchError) {
        console.error(
          `❌ Error searching Spotify for "${song.title}":`,
          searchError
        );
        notFoundSongs.push(song);
      }
    }

    console.log(
      `🎵 Found ${foundTracks.length} tracks on Spotify, ${notFoundSongs.length} not found`
    );

    if (foundTracks.length === 0) {
      return {
        success: false,
        error: "No songs found on Spotify",
        notFoundSongs,
      };
    }

    // Create playlist with found tracks
    return await this.createPlaylistWithTracks(userToken, {
      name: playlistName,
      description: options.description,
      isPublic: options.isPublic,
      tracks: foundTracks,
      generateCoverArt: options.generateCoverArt,
      coverArtPrompt: options.coverArtPrompt,
    });
  }

  /**
   * Creates an Apple Music playlist from AI-generated songs
   */
  private async createAppleMusicPlaylistFromSongs(
    userToken: string,
    playlistName: string,
    songs: Array<{ title: string; artist: string; [key: string]: any }>,
    options: {
      description?: string;
      isPublic?: boolean;
      generateCoverArt?: boolean;
      coverArtPrompt?: string;
    }
  ) {
    console.log(`🔍 Searching Apple Music for ${songs.length} songs...`);

    const foundTracks: any[] = [];
    const notFoundSongs: any[] = [];

    // Search for each song on Apple Music
    for (const song of songs) {
      try {
        const searchQuery = `${song.title} ${song.artist}`;
        console.log(`🔍 Searching Apple Music: "${searchQuery}"`);

        const searchResults = await this.appleMusic.searchSongs(searchQuery, 1);

        if (searchResults && searchResults.length > 0) {
          const track = searchResults[0];
          foundTracks.push({
            ...track,
            originalSong: song,
          });
          console.log(
            `✅ Found on Apple Music: "${track.attributes.name}" by ${track.attributes.artistName}`
          );
        } else {
          notFoundSongs.push(song);
          console.log(
            `❌ Not found on Apple Music: "${song.title}" by ${song.artist}`
          );
        }
      } catch (searchError) {
        console.error(
          `❌ Error searching Apple Music for "${song.title}":`,
          searchError
        );
        notFoundSongs.push(song);
      }
    }

    console.log(
      `🍎 Found ${foundTracks.length} tracks on Apple Music, ${notFoundSongs.length} not found`
    );

    if (foundTracks.length === 0) {
      return {
        success: false,
        error: "No songs found on Apple Music",
        notFoundSongs,
      };
    }

    // Create Apple Music playlist
    try {
      console.log(`🍎 Creating Apple Music playlist: "${playlistName}"`);

      const trackIds = foundTracks.map((track) => track.id);
      const playlist = await this.appleMusic.createPlaylist(
        userToken,
        playlistName,
        options.description,
        trackIds
      );

      console.log(`✅ Created Apple Music playlist: ${playlist.id}`);

      // Format tracks for response
      const formattedTracks = foundTracks.map((track) => ({
        name: track.attributes.name,
        artist: track.attributes.artistName,
        album: track.attributes.albumName,
        genre: track.attributes.genreNames?.join(", ") || "",
        releaseDate: track.attributes.releaseDate,
        artwork: track.attributes.artwork
          ? this.appleMusic.getArtworkUrl(track.attributes.artwork)
          : undefined,
        previewUrl: track.attributes.previews?.[0]?.url,
        appleMusicUrl: track.attributes.url,
        originalSuggestion: track.originalSong,
      }));

      return {
        success: true,
        playlist: {
          id: playlist.id,
          name: playlist.attributes.name,
          description: playlist.attributes.description?.standard,
          trackCount: playlist.attributes.trackCount,
          canEdit: playlist.attributes.canEdit,
          dateAdded: playlist.attributes.dateAdded,
          artwork: playlist.attributes.artwork
            ? this.appleMusic.getArtworkUrl(playlist.attributes.artwork)
            : undefined,
        },
        tracks: formattedTracks,
        notFoundSongs,
      };
    } catch (error) {
      console.error("❌ Apple Music playlist creation failed:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
        notFoundSongs,
      };
    }
  }

  /**
   * Creates a Spotify playlist with tracks and optional cover art
   * This consolidates all the duplicate playlist creation logic
   */
  async createPlaylistWithTracks(
    userToken: string,
    options: SpotifyPlaylistCreationOptions
  ): Promise<SpotifyPlaylistCreationResult> {
    const {
      name,
      description,
      isPublic = true,
      tracks,
      generateCoverArt = false,
      coverArtPrompt,
    } = options;

    try {
      console.log(`🎵 Creating Spotify playlist: "${name}"`);

      // Step 1: Create the playlist
      const playlist = await this.spotify.createPlaylist(
        userToken,
        name,
        description || `AI-generated playlist: ${name}`,
        isPublic
      );

      console.log(`✅ Created playlist: ${playlist.id}`);

      // Step 2: Add tracks to playlist
      if (tracks.length > 0) {
        const trackUris = tracks.map((track) => track.uri);
        await this.spotify.addTracksToPlaylist(
          userToken,
          playlist.id,
          trackUris
        );
        console.log(`✅ Added ${tracks.length} tracks to playlist`);
      }

      // Step 3: Generate and upload cover art (optional)
      let coverArtUrl: string | null = null;
      if (generateCoverArt) {
        try {
          console.log(`🎨 Generating cover art for playlist...`);
          const prompt =
            coverArtPrompt ||
            `Create a vibrant, artistic cover for a music playlist called "${name}". Style: modern, colorful, music-themed, professional album cover design.`;

          const imageUrl = await imageService.generatePlaylistCover(
            name,
            prompt
          );

          if (imageUrl) {
            console.log(`🎨 Cover art generated: ${imageUrl}`);
            coverArtUrl = imageUrl;

            // Upload cover art to Spotify
            await this.spotify.uploadPlaylistCover(
              userToken,
              playlist.id,
              imageUrl
            );
            console.log(`✅ Cover art uploaded to Spotify playlist`);
          } else {
            console.log(`⚠️ Cover art generation failed`);
          }
        } catch (coverError) {
          console.error("❌ Cover art generation/upload failed:", coverError);
          // Continue without cover art
        }
      }

      // Step 4: Format tracks for response
      const formattedTracks = tracks.map((track) => ({
        name: track.name,
        artist: track.artists.map((a: any) => a.name).join(", "),
        album: track.album.name,
        popularity: track.popularity,
        spotify_url: track.external_urls.spotify,
        uri: track.uri,
        id: track.id,
        preview_url: track.preview_url,
        ...(track.originalSong && { originalSuggestion: track.originalSong }),
      }));

      return {
        success: true,
        playlist: {
          id: playlist.id,
          name: playlist.name,
          description: playlist.description,
          public: playlist.public,
          spotify_url: playlist.external_urls.spotify,
          tracks_added: tracks.length,
          ...(coverArtUrl && { cover_art: coverArtUrl }),
        },
        tracks: formattedTracks,
      };
    } catch (error) {
      console.error("❌ Spotify playlist creation failed:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  /**
   * Search for tracks on Spotify and create a playlist
   * This handles the common pattern of searching for songs and creating playlists
   */
  async searchAndCreatePlaylist(
    userToken: string,
    playlistName: string,
    songs: Array<{ title: string; artist: string; [key: string]: any }>,
    options: {
      description?: string;
      isPublic?: boolean;
      generateCoverArt?: boolean;
      coverArtPrompt?: string;
    } = {}
  ): Promise<SpotifyPlaylistCreationResult & { notFoundSongs: any[] }> {
    const {
      description,
      isPublic = true,
      generateCoverArt = false,
      coverArtPrompt,
    } = options;

    console.log(`🔍 Searching Spotify for ${songs.length} songs...`);

    const foundTracks: any[] = [];
    const notFoundSongs: any[] = [];

    // Search for each song on Spotify
    for (const song of songs) {
      try {
        const searchQuery = `${song.title} ${song.artist}`;
        console.log(`🔍 Searching: "${searchQuery}"`);

        const searchResults = await this.spotify.searchTracks(searchQuery, 1);

        if (
          searchResults.tracks?.items &&
          searchResults.tracks.items.length > 0
        ) {
          const track = searchResults.tracks.items[0];
          foundTracks.push({
            ...track,
            originalSong: song,
          });
          console.log(`✅ Found: "${track.name}" by ${track.artists[0]?.name}`);
        } else {
          notFoundSongs.push(song);
          console.log(`❌ Not found: "${song.title}" by ${song.artist}`);
        }
      } catch (searchError) {
        console.error(`❌ Error searching for "${song.title}":`, searchError);
        notFoundSongs.push(song);
      }
    }

    console.log(
      `🎵 Found ${foundTracks.length} tracks on Spotify, ${notFoundSongs.length} not found`
    );

    // Create playlist with found tracks
    const result = await this.createPlaylistWithTracks(userToken, {
      name: playlistName,
      description,
      isPublic,
      tracks: foundTracks,
      generateCoverArt,
      coverArtPrompt,
    });

    return {
      ...result,
      notFoundSongs,
    };
  }
}

// Backward compatibility: Keep the original SpotifyPlaylistService class
export class SpotifyPlaylistService {
  constructor(private spotify: SpotifyService) {}

  /**
   * Creates a Spotify playlist with tracks and optional cover art
   * This consolidates all the duplicate playlist creation logic
   */
  async createPlaylistWithTracks(
    userToken: string,
    options: SpotifyPlaylistCreationOptions
  ): Promise<SpotifyPlaylistCreationResult> {
    const {
      name,
      description,
      isPublic = true,
      tracks,
      generateCoverArt = false,
      coverArtPrompt,
    } = options;

    try {
      console.log(`🎵 Creating Spotify playlist: "${name}"`);

      // Step 1: Create the playlist
      const playlist = await this.spotify.createPlaylist(
        userToken,
        name,
        description || `AI-generated playlist: ${name}`,
        isPublic
      );

      console.log(`✅ Created playlist: ${playlist.id}`);

      // Step 2: Add tracks to playlist
      if (tracks.length > 0) {
        const trackUris = tracks.map((track) => track.uri);
        await this.spotify.addTracksToPlaylist(
          userToken,
          playlist.id,
          trackUris
        );
        console.log(`✅ Added ${tracks.length} tracks to playlist`);
      }

      // Step 3: Generate and upload cover art (optional)
      let coverArtUrl: string | null = null;
      if (generateCoverArt) {
        try {
          console.log(`🎨 Generating cover art for playlist...`);
          const prompt =
            coverArtPrompt ||
            `Create a vibrant, artistic cover for a music playlist called "${name}". Style: modern, colorful, music-themed, professional album cover design.`;

          const imageUrl = await imageService.generatePlaylistCover(
            name,
            prompt
          );

          if (imageUrl) {
            console.log(`🎨 Cover art generated: ${imageUrl}`);
            coverArtUrl = imageUrl;

            // Upload cover art to Spotify
            await this.spotify.uploadPlaylistCover(
              userToken,
              playlist.id,
              imageUrl
            );
            console.log(`✅ Cover art uploaded to Spotify playlist`);
          } else {
            console.log(`⚠️ Cover art generation failed`);
          }
        } catch (coverError) {
          console.error("❌ Cover art generation/upload failed:", coverError);
          // Continue without cover art
        }
      }

      // Step 4: Format tracks for response
      const formattedTracks = tracks.map((track) => ({
        name: track.name,
        artist: track.artists.map((a: any) => a.name).join(", "),
        album: track.album.name,
        popularity: track.popularity,
        spotify_url: track.external_urls.spotify,
        uri: track.uri,
        id: track.id,
        preview_url: track.preview_url,
        ...(track.originalSong && { originalSuggestion: track.originalSong }),
      }));

      return {
        success: true,
        playlist: {
          id: playlist.id,
          name: playlist.name,
          description: playlist.description,
          public: playlist.public,
          spotify_url: playlist.external_urls.spotify,
          tracks_added: tracks.length,
          ...(coverArtUrl && { cover_art: coverArtUrl }),
        },
        tracks: formattedTracks,
      };
    } catch (error) {
      console.error("❌ Spotify playlist creation failed:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  /**
   * Search for tracks on Spotify and create a playlist
   * This handles the common pattern of searching for songs and creating playlists
   */
  async searchAndCreatePlaylist(
    userToken: string,
    playlistName: string,
    songs: Array<{ title: string; artist: string; [key: string]: any }>,
    options: {
      description?: string;
      isPublic?: boolean;
      generateCoverArt?: boolean;
      coverArtPrompt?: string;
    } = {}
  ): Promise<SpotifyPlaylistCreationResult & { notFoundSongs: any[] }> {
    const {
      description,
      isPublic = true,
      generateCoverArt = false,
      coverArtPrompt,
    } = options;

    console.log(`🔍 Searching Spotify for ${songs.length} songs...`);

    const foundTracks: any[] = [];
    const notFoundSongs: any[] = [];

    // Search for each song on Spotify
    for (const song of songs) {
      try {
        const searchQuery = `${song.title} ${song.artist}`;
        console.log(`🔍 Searching: "${searchQuery}"`);

        const searchResults = await this.spotify.searchTracks(searchQuery, 1);

        if (
          searchResults.tracks?.items &&
          searchResults.tracks.items.length > 0
        ) {
          const track = searchResults.tracks.items[0];
          foundTracks.push({
            ...track,
            originalSong: song,
          });
          console.log(`✅ Found: "${track.name}" by ${track.artists[0]?.name}`);
        } else {
          notFoundSongs.push(song);
          console.log(`❌ Not found: "${song.title}" by ${song.artist}`);
        }
      } catch (searchError) {
        console.error(`❌ Error searching for "${song.title}":`, searchError);
        notFoundSongs.push(song);
      }
    }

    console.log(
      `🎵 Found ${foundTracks.length} tracks on Spotify, ${notFoundSongs.length} not found`
    );

    // Create playlist with found tracks
    const result = await this.createPlaylistWithTracks(userToken, {
      name: playlistName,
      description,
      isPublic,
      tracks: foundTracks,
      generateCoverArt,
      coverArtPrompt,
    });

    return {
      ...result,
      notFoundSongs,
    };
  }
}

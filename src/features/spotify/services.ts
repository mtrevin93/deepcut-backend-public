import {
  SpotifyTrack,
  SpotifyArtist,
  SpotifyPlaylist,
  SpotifyDevice,
  SpotifyPlaybackState,
  SpotifyUserProfile,
  SpotifySearchResults,
  SpotifyTokenResponse,
  SpotifyCredentials,
} from "./types.js";
// @ts-ignore
import sharp from "sharp";

export class SpotifyService {
  private accessToken: string | null = null;
  private tokenExpiry: number = 0;
  private credentials: SpotifyCredentials;

  constructor(credentials: SpotifyCredentials) {
    this.credentials = credentials;
  }

  // Authentication methods
  async getClientCredentialsToken(): Promise<string> {
    // Check if token is still valid (with 5 minute buffer)
    if (this.accessToken && Date.now() < this.tokenExpiry - 300000) {
      return this.accessToken;
    }

    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(
          `${this.credentials.clientId}:${this.credentials.clientSecret}`
        ).toString("base64")}`,
      },
      body: "grant_type=client_credentials",
    });

    if (!response.ok) {
      throw new Error(`Spotify auth failed: ${response.status}`);
    }

    const data: SpotifyTokenResponse = await response.json();
    this.accessToken = data.access_token;
    this.tokenExpiry = Date.now() + data.expires_in * 1000;

    return this.accessToken;
  }

  async exchangeCodeForToken(
    code: string,
    codeVerifier: string,
    redirectUri: string
  ): Promise<SpotifyTokenResponse> {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(
          `${this.credentials.clientId}:${this.credentials.clientSecret}`
        ).toString("base64")}`,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      throw new Error(
        `Token exchange failed: ${response.status} - ${errorData}`
      );
    }

    return response.json();
  }

  async refreshUserToken(refreshToken: string): Promise<SpotifyTokenResponse> {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(
          `${this.credentials.clientId}:${this.credentials.clientSecret}`
        ).toString("base64")}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
    });

    if (!response.ok) {
      throw new Error(`Token refresh failed: ${response.status}`);
    }

    return response.json();
  }

  // Search methods
  async searchTracks(
    query: string,
    limit: number = 5
  ): Promise<SpotifySearchResults> {
    const token = await this.getClientCredentialsToken();

    const response = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(
        query
      )}&type=track&limit=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Spotify search failed: ${response.status}`);
    }

    return response.json();
  }

  async searchArtists(
    query: string,
    limit: number = 5
  ): Promise<SpotifySearchResults> {
    const token = await this.getClientCredentialsToken();

    const response = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(
        query
      )}&type=artist&limit=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Spotify artist search failed: ${response.status}`);
    }

    return response.json();
  }

  async getTrack(trackId: string): Promise<SpotifyTrack> {
    const token = await this.getClientCredentialsToken();

    const response = await fetch(
      `https://api.spotify.com/v1/tracks/${trackId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Spotify track fetch failed: ${response.status}`);
    }

    return response.json();
  }

  // User profile methods
  async getUserProfile(userToken: string): Promise<SpotifyUserProfile> {
    const response = await fetch("https://api.spotify.com/v1/me", {
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to get user profile: ${response.status}`);
    }

    return response.json();
  }

  async getUserPlaylists(
    userToken: string,
    limit: number = 20
  ): Promise<{ items: SpotifyPlaylist[]; total: number }> {
    const response = await fetch(
      `https://api.spotify.com/v1/me/playlists?limit=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${userToken}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to get playlists: ${response.status}`);
    }

    return response.json();
  }

  async getUserSavedTracks(
    userToken: string,
    limit: number = 20
  ): Promise<{
    items: Array<{ track: SpotifyTrack; added_at: string }>;
    total: number;
  }> {
    const response = await fetch(
      `https://api.spotify.com/v1/me/tracks?limit=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${userToken}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to get saved tracks: ${response.status}`);
    }

    return response.json();
  }

  async getUserTopTracks(
    userToken: string,
    timeRange: string = "medium_term",
    limit: number = 20
  ): Promise<{ items: SpotifyTrack[] }> {
    const response = await fetch(
      `https://api.spotify.com/v1/me/top/tracks?time_range=${timeRange}&limit=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${userToken}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to get top tracks: ${response.status}`);
    }

    return response.json();
  }

  // Playback control methods
  async getCurrentPlayback(
    userToken: string
  ): Promise<SpotifyPlaybackState | null> {
    console.log("🔍 Making Spotify API call to get current playback...");
    const response = await fetch("https://api.spotify.com/v1/me/player", {
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    console.log("🔍 Spotify API response status:", response.status);

    if (response.status === 204) {
      console.log("🔍 No active device (204 status)");
      return null; // No active device
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.log("🔍 Spotify API error:", response.status, errorText);
      throw new Error(
        `Failed to get playback state: ${response.status} - ${errorText}`
      );
    }

    const data = await response.json();
    console.log("🔍 Spotify API response data:", data);
    return data;
  }

  async playTrack(
    userToken: string,
    trackUri?: string,
    deviceId?: string
  ): Promise<{ success: boolean }> {
    const body: any = {};
    if (trackUri) {
      body.uris = [trackUri];
    }

    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`
      : "https://api.spotify.com/v1/me/player/play";

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${userToken}`,
        "Content-Type": "application/json",
      },
      body: trackUri ? JSON.stringify(body) : undefined,
    });

    if (!response.ok && response.status !== 204) {
      throw new Error(`Failed to play track: ${response.status}`);
    }

    return { success: true };
  }

  async pausePlayback(
    userToken: string,
    deviceId?: string
  ): Promise<{ success: boolean }> {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/pause?device_id=${deviceId}`
      : "https://api.spotify.com/v1/me/player/pause";

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    if (!response.ok && response.status !== 204) {
      throw new Error(`Failed to pause playback: ${response.status}`);
    }

    return { success: true };
  }

  async skipToNext(
    userToken: string,
    deviceId?: string
  ): Promise<{ success: boolean }> {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/next?device_id=${deviceId}`
      : "https://api.spotify.com/v1/me/player/next";

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    if (!response.ok && response.status !== 204) {
      throw new Error(`Failed to skip to next track: ${response.status}`);
    }

    return { success: true };
  }

  async skipToPrevious(
    userToken: string,
    deviceId?: string
  ): Promise<{ success: boolean }> {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/previous?device_id=${deviceId}`
      : "https://api.spotify.com/v1/me/player/previous";

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    if (!response.ok && response.status !== 204) {
      throw new Error(`Failed to skip to previous track: ${response.status}`);
    }

    return { success: true };
  }

  async getAvailableDevices(
    userToken: string
  ): Promise<{ devices: SpotifyDevice[] }> {
    const response = await fetch(
      "https://api.spotify.com/v1/me/player/devices",
      {
        headers: {
          Authorization: `Bearer ${userToken}`,
        },
      }
    );
    console.log(userToken);

    if (!response.ok) {
      throw new Error(`Failed to get devices: ${response.status}`);
    }

    return response.json();
  }

  // Volume control
  async setVolume(
    userToken: string,
    volumePercent: number,
    deviceId?: string
  ): Promise<{ success: boolean }> {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/volume?volume_percent=${volumePercent}&device_id=${deviceId}`
      : `https://api.spotify.com/v1/me/player/volume?volume_percent=${volumePercent}`;

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    if (!response.ok && response.status !== 204) {
      throw new Error(`Failed to set volume: ${response.status}`);
    }

    return { success: true };
  }

  // Repeat and shuffle controls
  async setRepeatMode(
    userToken: string,
    state: "off" | "track" | "context",
    deviceId?: string
  ): Promise<{ success: boolean }> {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/repeat?state=${state}&device_id=${deviceId}`
      : `https://api.spotify.com/v1/me/player/repeat?state=${state}`;

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    if (!response.ok && response.status !== 204) {
      throw new Error(`Failed to set repeat mode: ${response.status}`);
    }

    return { success: true };
  }

  async setShuffleMode(
    userToken: string,
    state: boolean,
    deviceId?: string
  ): Promise<{ success: boolean }> {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/shuffle?state=${state}&device_id=${deviceId}`
      : `https://api.spotify.com/v1/me/player/shuffle?state=${state}`;

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    if (!response.ok && response.status !== 204) {
      throw new Error(`Failed to set shuffle mode: ${response.status}`);
    }

    return { success: true };
  }

  // Queue management
  async addToQueue(
    userToken: string,
    uri: string,
    deviceId?: string
  ): Promise<{ success: boolean }> {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/queue?uri=${uri}&device_id=${deviceId}`
      : `https://api.spotify.com/v1/me/player/queue?uri=${uri}`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    if (!response.ok && response.status !== 204) {
      throw new Error(`Failed to add to queue: ${response.status}`);
    }

    return { success: true };
  }

  // Advanced search methods
  async searchAlbums(
    query: string,
    limit: number = 5
  ): Promise<SpotifySearchResults> {
    const token = await this.getClientCredentialsToken();

    const response = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(
        query
      )}&type=album&limit=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Spotify album search failed: ${response.status}`);
    }

    return response.json();
  }

  async searchPlaylists(
    query: string,
    limit: number = 5
  ): Promise<SpotifySearchResults> {
    const token = await this.getClientCredentialsToken();

    const response = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(
        query
      )}&type=playlist&limit=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Spotify playlist search failed: ${response.status}`);
    }

    return response.json();
  }

  async searchEpisodes(
    query: string,
    limit: number = 5
  ): Promise<SpotifySearchResults> {
    const token = await this.getClientCredentialsToken();

    const response = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(
        query
      )}&type=episode&limit=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Spotify episode search failed: ${response.status}`);
    }

    return response.json();
  }

  // Playlist management
  async createPlaylist(
    userToken: string,
    name: string,
    description?: string,
    isPublic: boolean = true
  ): Promise<any> {
    console.log(`🎵 Creating playlist with name: "${name}"`);

    try {
      const userId = await this.getCurrentUserId(userToken);
      console.log(`🎵 User ID: ${userId}`);

      const playlistData = {
        name: name.trim(),
        description: description?.trim() || "",
        public: isPublic,
      };

      console.log(`🎵 Playlist data:`, playlistData);

      const response = await fetch(
        `https://api.spotify.com/v1/users/${userId}/playlists`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${userToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(playlistData),
        }
      );

      console.log(`🎵 Spotify API response status: ${response.status}`);

      if (!response.ok) {
        const errorText = await response.text();
        console.error(
          `❌ Spotify API error: ${response.status} - ${errorText}`
        );
        throw new Error(
          `Failed to create playlist: ${response.status} - ${errorText}`
        );
      }

      const result = await response.json();
      console.log(`✅ Playlist created successfully:`, result);
      return result;
    } catch (error) {
      console.error(`❌ Error in createPlaylist:`, error);
      throw error;
    }
  }

  async addTracksToPlaylist(
    userToken: string,
    playlistId: string,
    trackUris: string[]
  ): Promise<{ success: boolean }> {
    const response = await fetch(
      `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${userToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          uris: trackUris,
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to add tracks to playlist: ${response.status}`);
    }

    return { success: true };
  }

  async removeTracksFromPlaylist(
    userToken: string,
    playlistId: string,
    trackUris: string[]
  ): Promise<{ success: boolean }> {
    const response = await fetch(
      `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${userToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tracks: trackUris.map((uri) => ({ uri })),
        }),
      }
    );

    if (!response.ok) {
      throw new Error(
        `Failed to remove tracks from playlist: ${response.status}`
      );
    }

    return { success: true };
  }

  async getPlaylistTracks(
    userToken: string,
    playlistId: string,
    limit: number = 20
  ): Promise<any> {
    const response = await fetch(
      `https://api.spotify.com/v1/playlists/${playlistId}/tracks?limit=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${userToken}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to get playlist tracks: ${response.status}`);
    }

    return response.json();
  }

  // Helper method to get current user ID
  private async getCurrentUserId(userToken: string): Promise<string> {
    const profile = await this.getUserProfile(userToken);
    return profile.id;
  }

  // Seek to position
  async seekToPosition(
    userToken: string,
    positionMs: number,
    deviceId?: string
  ): Promise<{ success: boolean }> {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/seek?position_ms=${positionMs}&device_id=${deviceId}`
      : `https://api.spotify.com/v1/me/player/seek?position_ms=${positionMs}`;

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    });

    if (!response.ok && response.status !== 204) {
      throw new Error(`Failed to seek to position: ${response.status}`);
    }

    return { success: true };
  }

  // Upload playlist cover image
  async uploadPlaylistCover(
    userToken: string,
    playlistId: string,
    imageUrl: string
  ): Promise<{ success: boolean }> {
    try {
      console.log(`🎨 Uploading playlist cover for playlist: ${playlistId}`);
      console.log(`🎨 Image URL: ${imageUrl}`);

      // First, fetch the image data
      const imageResponse = await fetch(imageUrl);
      if (!imageResponse.ok) {
        throw new Error(`Failed to fetch image: ${imageResponse.status}`);
      }

      const imageBuffer = await imageResponse.arrayBuffer();

      // Compress the image to fit Spotify's 256 KB limit
      let compressedBuffer: Buffer;
      let quality = 80; // Start with 80% quality

      do {
        console.log(`🎨 Compressing image with quality: ${quality}%`);

        compressedBuffer = await sharp(Buffer.from(imageBuffer))
          .resize(640, 640, {
            // Resize to smaller dimensions
            fit: "cover",
            withoutEnlargement: true,
          })
          .jpeg({
            quality: quality,
            progressive: true,
            mozjpeg: true, // Use mozjpeg for better compression
          })
          .toBuffer();

        const compressedSizeKB = compressedBuffer.length / 1024;
        console.log(
          `🎨 Compressed image size: ${compressedSizeKB.toFixed(2)} KB`
        );

        if (compressedSizeKB <= 256) {
          console.log(
            `✅ Image compressed successfully to ${compressedSizeKB.toFixed(
              2
            )} KB`
          );
          break;
        }

        quality -= 10; // Reduce quality by 10%
      } while (quality > 20 && compressedBuffer.length / 1024 > 256);

      // Final size check
      const finalSizeKB = compressedBuffer.length / 1024;
      console.log(`🎨 Final image size: ${finalSizeKB.toFixed(2)} KB`);

      if (finalSizeKB > 256) {
        console.warn(
          `⚠️ Image size (${finalSizeKB.toFixed(
            2
          )} KB) still exceeds Spotify's 256 KB limit after compression`
        );
        // We'll still try to upload it, but Spotify might reject it
      }

      // Convert to base64 (Spotify requires base64 encoded JPEG)
      const base64Image = compressedBuffer.toString("base64");

      // Upload to Spotify using the correct endpoint and format
      const response = await fetch(
        `https://api.spotify.com/v1/playlists/${playlistId}/images`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${userToken}`,
            "Content-Type": "image/jpeg",
          },
          body: base64Image,
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error(
          `❌ Failed to upload playlist cover: ${response.status} - ${errorText}`
        );

        // Check for specific error cases
        if (response.status === 401) {
          throw new Error(
            "Authentication failed. Please reconnect your Spotify account."
          );
        } else if (response.status === 403) {
          throw new Error(
            "Permission denied. Make sure your Spotify account has playlist modification permissions."
          );
        } else if (response.status === 413) {
          throw new Error(
            "Image too large. Please use an image smaller than 256 KB."
          );
        } else {
          throw new Error(
            `Failed to upload playlist cover: ${response.status} - ${errorText}`
          );
        }
      }

      console.log(`✅ Playlist cover uploaded successfully`);
      return { success: true };
    } catch (error) {
      console.error(`❌ Error uploading playlist cover:`, error);
      throw error;
    }
  }

  // Get available genre seeds (using curated list since Spotify API endpoint was deprecated)
  async getAvailableGenres(): Promise<string[]> {
    // Spotify's available-genre-seeds endpoint was deprecated, so we use a comprehensive list
    // based on the last known available genres from Spotify's recommendations API
    // This list is used for Spotify's search API which still accepts these genre terms
    return [
      "acoustic",
      "afrobeat",
      "alt-rock",
      "alternative",
      "ambient",
      "ancient",
      "arabic",
      "blues",
      "bossanova",
      "brazil",
      "breakbeat",
      "british",
      "chill",
      "classical",
      "club",
      "country",
      "dance",
      "dancehall",
      "dark-ambient",
      "darksynth",
      "deep-house",
      "disco",
      "downtempo",
      "drum-and-bass",
      "dub",
      "dubstep",
      "electronic",
      "experimental",
      "folk",
      "funk",
      "garage",
      "gospel",
      "groove",
      "grunge",
      "hip-hop",
      "house",
      "indie",
      "indie-pop",
      "industrial",
      "instrumental",
      "jazz",
      "latin",
      "lo-fi",
      "metal",
      "new-wave",
      "pop",
      "post-rock",
      "progressive",
      "psychedelic",
      "punk",
      "r-n-b",
      "reggae",
      "retrowave",
      "rock",
      "shoegaze",
      "soul",
      "synthpop",
      "synthwave",
      "techno",
      "trance",
      "trip-hop",
      "world-music",
    ];
  }

  // Map Last.fm genres to Spotify-compatible search terms
  mapLastfmGenresToSpotify(lastfmGenres: string[]): string[] {
    const genreMapping: Record<string, string> = {
      // Direct mappings
      rock: "rock",
      pop: "pop",
      jazz: "jazz",
      blues: "blues",
      folk: "folk",
      country: "country",
      electronic: "electronic",
      classical: "classical",
      reggae: "reggae",
      funk: "funk",
      soul: "soul",
      punk: "punk",
      metal: "metal",
      house: "house",
      techno: "techno",
      trance: "trance",
      ambient: "ambient",
      indie: "indie",
      alternative: "alternative",
      disco: "disco",
      garage: "garage",
      gospel: "gospel",
      groove: "groove",
      grunge: "grunge",

      // Last.fm to Spotify mappings
      "alternative rock": "alt-rock",
      "indie rock": "indie",
      "post-rock": "post-rock",
      "progressive rock": "progressive",
      "heavy metal": "metal",
      "death metal": "metal",
      "black metal": "metal",
      "punk rock": "punk",
      "hardcore punk": "punk",
      "indie pop": "indie-pop",
      synthwave: "synthwave",
      retrowave: "retrowave",
      darksynth: "darksynth",
      chillout: "chill",
      downtempo: "downtempo",
      "lo-fi": "lo-fi",
      "trip-hop": "trip-hop",
      "drum and bass": "drum-and-bass",
      "deep house": "deep-house",
      "hip hop": "hip-hop",
      "r&b": "r-n-b",
      "rhythm and blues": "r-n-b",
      "new wave": "new-wave",
      shoegaze: "shoegaze",
      "world music": "world-music",
      "bossa nova": "bossanova",
      breakbeat: "breakbeat",
      dubstep: "dubstep",
      experimental: "experimental",
      industrial: "industrial",
      instrumental: "instrumental",
      psychedelic: "psychedelic",
      synthpop: "synthpop",
      afrobeat: "afrobeat",
      dancehall: "dancehall",
      acoustic: "acoustic",

      // Enhanced reggaeton and Latin mappings
      reggaeton: "latin", // Map reggaeton to latin for Spotify search
      reggatone: "latin", // Common misspelling
      regeton: "latin",
      perreo: "latin",
      dembow: "latin",
      urbano: "latin",
      "latin trap": "latin",
      salsa: "latin",
      bachata: "latin",
      merengue: "latin",
      cumbia: "latin",
      urban: "hip-hop", // Urban music often maps to hip-hop in Spotify
    };

    const spotifyGenres: string[] = [];
    const availableSpotifyGenres = [
      "acoustic",
      "afrobeat",
      "alt-rock",
      "alternative",
      "ambient",
      "ancient",
      "arabic",
      "blues",
      "bossanova",
      "brazil",
      "breakbeat",
      "british",
      "chill",
      "classical",
      "club",
      "country",
      "dance",
      "dancehall",
      "dark-ambient",
      "darksynth",
      "deep-house",
      "disco",
      "downtempo",
      "drum-and-bass",
      "dub",
      "dubstep",
      "electronic",
      "experimental",
      "folk",
      "funk",
      "garage",
      "gospel",
      "groove",
      "grunge",
      "hip-hop",
      "house",
      "indie",
      "indie-pop",
      "industrial",
      "instrumental",
      "jazz",
      "latin",
      "lo-fi",
      "metal",
      "new-wave",
      "pop",
      "post-rock",
      "progressive",
      "psychedelic",
      "punk",
      "r-n-b",
      "reggae",
      "retrowave",
      "rock",
      "shoegaze",
      "soul",
      "synthpop",
      "synthwave",
      "techno",
      "trance",
      "trip-hop",
      "world-music",
    ];

    for (const lastfmGenre of lastfmGenres) {
      const normalized = lastfmGenre.toLowerCase().trim();

      // Try direct mapping first
      if (genreMapping[normalized]) {
        const spotifyGenre = genreMapping[normalized];
        if (
          availableSpotifyGenres.includes(spotifyGenre) &&
          !spotifyGenres.includes(spotifyGenre)
        ) {
          spotifyGenres.push(spotifyGenre);
        }
      }
      // Try direct match if it exists in Spotify genres
      else if (
        availableSpotifyGenres.includes(normalized) &&
        !spotifyGenres.includes(normalized)
      ) {
        spotifyGenres.push(normalized);
      }
      // Try partial matching for compound genres
      else {
        for (const spotifyGenre of availableSpotifyGenres) {
          if (
            normalized.includes(spotifyGenre.replace("-", " ")) ||
            spotifyGenre.replace("-", " ").includes(normalized)
          ) {
            if (!spotifyGenres.includes(spotifyGenre)) {
              spotifyGenres.push(spotifyGenre);
              break;
            }
          }
        }
      }
    }

    return spotifyGenres.slice(0, 4); // Limit to 4 genres
  }
}

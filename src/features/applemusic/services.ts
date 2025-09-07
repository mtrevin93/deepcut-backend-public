import jwt from "jsonwebtoken";
import {
  AppleMusicCredentials,
  AppleMusicSong,
  AppleMusicArtist,
  AppleMusicAlbum,
  AppleMusicPlaylist,
  AppleMusicSearchResults,
  AppleMusicUserProfile,
  AppleMusicLibraryPlaylist,
  AppleMusicLibrarySong,
  AppleMusicResponse,
  AppleMusicSingleResponse,
  AppleMusicSearchParams,
  AppleMusicCatalogParams,
  AppleMusicLibraryParams,
  AppleMusicGenre,
  AppleMusicChart,
  AppleMusicRecommendation,
  AppleMusicErrorResponse,
} from "./types.js";

export class AppleMusicService {
  private developerToken: string | null = null;
  private tokenExpiry: number = 0;
  private credentials: AppleMusicCredentials;
  private readonly baseUrl = "https://api.music.apple.com/v1";

  constructor(credentials: AppleMusicCredentials) {
    this.credentials = credentials;
  }

  // Authentication methods
  private generateDeveloperToken(): string {
    const now = Math.floor(Date.now() / 1000);
    const expiry = now + 180 * 24 * 60 * 60; // 180 days (max allowed)

    const payload = {
      iss: this.credentials.teamId,
      iat: now,
      exp: expiry,
    };

    const header = {
      alg: "ES256",
      kid: this.credentials.keyId,
    };

    return jwt.sign(payload, this.credentials.privateKey, {
      algorithm: "ES256",
      header,
    });
  }

  async getDeveloperToken(): Promise<string> {
    // Check if token is still valid (with 1 day buffer)
    if (this.developerToken && Date.now() < this.tokenExpiry - 86400000) {
      return this.developerToken;
    }

    this.developerToken = this.generateDeveloperToken();
    this.tokenExpiry = Date.now() + 180 * 24 * 60 * 60 * 1000; // 180 days

    return this.developerToken;
  }

  // Helper method for API requests
  private async makeRequest<T>(
    endpoint: string,
    userToken?: string,
    options: RequestInit = {}
  ): Promise<T> {
    const developerToken = await this.getDeveloperToken();

    const headers: Record<string, string> = {
      Authorization: `Bearer ${developerToken}`,
      "Content-Type": "application/json",
      ...((options.headers as Record<string, string>) || {}),
    };

    // Add user token for personalized requests
    if (userToken) {
      headers["Music-User-Token"] = userToken;
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorData: AppleMusicErrorResponse = await response
        .json()
        .catch(() => ({
          errors: [
            {
              id: "unknown",
              status: response.status.toString(),
              code: "UNKNOWN_ERROR",
              title: "Unknown Error",
              detail: `Request failed with status ${response.status}`,
            },
          ],
        }));

      throw new Error(
        `Apple Music API error: ${response.status} - ${
          errorData.errors[0]?.detail || "Unknown error"
        }`
      );
    }

    return response.json();
  }

  // Search methods
  async searchCatalog(
    params: AppleMusicSearchParams
  ): Promise<AppleMusicSearchResults> {
    const queryParams = new URLSearchParams({
      term: params.term,
      limit: (params.limit || 25).toString(),
      offset: (params.offset || 0).toString(),
    });

    if (params.types) {
      queryParams.append("types", params.types);
    }
    if (params.l) {
      queryParams.append("l", params.l);
    }
    if (params.with) {
      queryParams.append("with", params.with);
    }

    return this.makeRequest<AppleMusicSearchResults>(
      `/catalog/us/search?${queryParams.toString()}`
    );
  }

  async searchSongs(
    query: string,
    limit: number = 25,
    storefront: string = "us"
  ): Promise<AppleMusicSong[]> {
    const results = await this.searchCatalog({
      term: query,
      types: "songs",
      limit,
    });

    return results.results.songs?.data || [];
  }

  async searchArtists(
    query: string,
    limit: number = 25,
    storefront: string = "us"
  ): Promise<AppleMusicArtist[]> {
    const results = await this.searchCatalog({
      term: query,
      types: "artists",
      limit,
    });

    return results.results.artists?.data || [];
  }

  async searchAlbums(
    query: string,
    limit: number = 25,
    storefront: string = "us"
  ): Promise<AppleMusicAlbum[]> {
    const results = await this.searchCatalog({
      term: query,
      types: "albums",
      limit,
    });

    return results.results.albums?.data || [];
  }

  async searchPlaylists(
    query: string,
    limit: number = 25,
    storefront: string = "us"
  ): Promise<AppleMusicPlaylist[]> {
    const results = await this.searchCatalog({
      term: query,
      types: "playlists",
      limit,
    });

    return results.results.playlists?.data || [];
  }

  // Catalog methods
  async getSong(
    songId: string,
    storefront: string = "us",
    include?: string
  ): Promise<AppleMusicSong> {
    const queryParams = new URLSearchParams();
    if (include) {
      queryParams.append("include", include);
    }

    const response = await this.makeRequest<
      AppleMusicSingleResponse<AppleMusicSong>
    >(`/catalog/${storefront}/songs/${songId}?${queryParams.toString()}`);

    if (!response.data.length) {
      throw new Error(`Song with ID ${songId} not found`);
    }

    return response.data[0];
  }

  async getArtist(
    artistId: string,
    storefront: string = "us",
    include?: string
  ): Promise<AppleMusicArtist> {
    const queryParams = new URLSearchParams();
    if (include) {
      queryParams.append("include", include);
    }

    const response = await this.makeRequest<
      AppleMusicSingleResponse<AppleMusicArtist>
    >(`/catalog/${storefront}/artists/${artistId}?${queryParams.toString()}`);

    if (!response.data.length) {
      throw new Error(`Artist with ID ${artistId} not found`);
    }

    return response.data[0];
  }

  async getAlbum(
    albumId: string,
    storefront: string = "us",
    include?: string
  ): Promise<AppleMusicAlbum> {
    const queryParams = new URLSearchParams();
    if (include) {
      queryParams.append("include", include);
    }

    const response = await this.makeRequest<
      AppleMusicSingleResponse<AppleMusicAlbum>
    >(`/catalog/${storefront}/albums/${albumId}?${queryParams.toString()}`);

    if (!response.data.length) {
      throw new Error(`Album with ID ${albumId} not found`);
    }

    return response.data[0];
  }

  async getPlaylist(
    playlistId: string,
    storefront: string = "us",
    include?: string
  ): Promise<AppleMusicPlaylist> {
    const queryParams = new URLSearchParams();
    if (include) {
      queryParams.append("include", include);
    }

    const response = await this.makeRequest<
      AppleMusicSingleResponse<AppleMusicPlaylist>
    >(
      `/catalog/${storefront}/playlists/${playlistId}?${queryParams.toString()}`
    );

    if (!response.data.length) {
      throw new Error(`Playlist with ID ${playlistId} not found`);
    }

    return response.data[0];
  }

  // Genre methods
  async getGenres(storefront: string = "us"): Promise<AppleMusicGenre[]> {
    const response = await this.makeRequest<
      AppleMusicResponse<AppleMusicGenre>
    >(`/catalog/${storefront}/genres`);

    return response.data;
  }

  async getGenre(
    genreId: string,
    storefront: string = "us"
  ): Promise<AppleMusicGenre> {
    const response = await this.makeRequest<
      AppleMusicSingleResponse<AppleMusicGenre>
    >(`/catalog/${storefront}/genres/${genreId}`);

    if (!response.data.length) {
      throw new Error(`Genre with ID ${genreId} not found`);
    }

    return response.data[0];
  }

  // Charts methods
  async getCharts(
    storefront: string = "us",
    types: string = "songs,albums,playlists",
    genre?: string,
    limit: number = 20
  ): Promise<AppleMusicChart[]> {
    const queryParams = new URLSearchParams({
      types,
      limit: limit.toString(),
    });

    if (genre) {
      queryParams.append("genre", genre);
    }

    const response = await this.makeRequest<{
      results: Record<string, AppleMusicChart[]>;
    }>(`/catalog/${storefront}/charts?${queryParams.toString()}`);

    // Flatten the results
    const charts: AppleMusicChart[] = [];
    Object.values(response.results).forEach((chartArray) => {
      charts.push(...chartArray);
    });

    return charts;
  }

  // User library methods (requires user token)
  async getUserProfile(userToken: string): Promise<AppleMusicUserProfile> {
    const response = await this.makeRequest<
      AppleMusicSingleResponse<AppleMusicUserProfile>
    >("/me", userToken);

    if (!response.data.length) {
      throw new Error("User profile not found");
    }

    return response.data[0];
  }

  async getUserLibraryPlaylists(
    userToken: string,
    params?: AppleMusicLibraryParams
  ): Promise<AppleMusicLibraryPlaylist[]> {
    const queryParams = new URLSearchParams();
    if (params?.limit) {
      queryParams.append("limit", params.limit.toString());
    }
    if (params?.offset) {
      queryParams.append("offset", params.offset.toString());
    }
    if (params?.include) {
      queryParams.append("include", params.include);
    }

    const response = await this.makeRequest<
      AppleMusicResponse<AppleMusicLibraryPlaylist>
    >(`/me/library/playlists?${queryParams.toString()}`, userToken);

    return response.data;
  }

  async getUserLibrarySongs(
    userToken: string,
    params?: AppleMusicLibraryParams
  ): Promise<AppleMusicLibrarySong[]> {
    const queryParams = new URLSearchParams();
    if (params?.limit) {
      queryParams.append("limit", params.limit.toString());
    }
    if (params?.offset) {
      queryParams.append("offset", params.offset.toString());
    }
    if (params?.include) {
      queryParams.append("include", params.include);
    }

    const response = await this.makeRequest<
      AppleMusicResponse<AppleMusicLibrarySong>
    >(`/me/library/songs?${queryParams.toString()}`, userToken);

    return response.data;
  }

  // Recommendations (requires user token)
  async getRecommendations(
    userToken: string,
    limit: number = 10
  ): Promise<AppleMusicRecommendation[]> {
    const queryParams = new URLSearchParams({
      limit: limit.toString(),
    });

    const response = await this.makeRequest<
      AppleMusicResponse<AppleMusicRecommendation>
    >(`/me/recommendations?${queryParams.toString()}`, userToken);

    return response.data;
  }

  // Playlist creation (requires user token)
  async createPlaylist(
    userToken: string,
    name: string,
    description?: string,
    trackIds?: string[]
  ): Promise<AppleMusicLibraryPlaylist> {
    const body: any = {
      attributes: {
        name: name.trim(),
      },
    };

    if (description) {
      body.attributes.description = description.trim();
    }

    if (trackIds && trackIds.length > 0) {
      body.relationships = {
        tracks: {
          data: trackIds.map((id) => ({
            id,
            type: "songs",
          })),
        },
      };
    }

    const response = await this.makeRequest<
      AppleMusicSingleResponse<AppleMusicLibraryPlaylist>
    >("/me/library/playlists", userToken, {
      method: "POST",
      body: JSON.stringify(body),
    });

    if (!response.data.length) {
      throw new Error("Failed to create playlist");
    }

    return response.data[0];
  }

  async addTracksToPlaylist(
    userToken: string,
    playlistId: string,
    trackIds: string[]
  ): Promise<{ success: boolean }> {
    const body = {
      data: trackIds.map((id) => ({
        id,
        type: "songs",
      })),
    };

    await this.makeRequest(
      `/me/library/playlists/${playlistId}/tracks`,
      userToken,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    );

    return { success: true };
  }

  // Genre-based suggestions
  async getGenreSuggestions(
    genre: string,
    limit: number = 25,
    storefront: string = "us"
  ): Promise<AppleMusicSong[]> {
    // First try to find the genre
    const genres = await this.getGenres(storefront);
    const matchingGenre = genres.find((g) =>
      g.attributes.name.toLowerCase().includes(genre.toLowerCase())
    );

    if (matchingGenre) {
      // Get charts for this specific genre
      const charts = await this.getCharts(
        storefront,
        "songs",
        matchingGenre.id,
        limit
      );
      const songChart = charts.find((chart) => chart.chart === "songs");

      if (songChart && songChart.data) {
        return songChart.data as AppleMusicSong[];
      }
    }

    // Fallback to search
    return this.searchSongs(`genre:${genre}`, limit, storefront);
  }

  // Utility methods
  formatDuration(durationMs: number): string {
    const minutes = Math.floor(durationMs / 60000);
    const seconds = Math.floor((durationMs % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }

  getArtworkUrl(artwork: any, size: number = 300): string {
    if (!artwork?.url) return "";

    return artwork.url
      .replace("{w}", size.toString())
      .replace("{h}", size.toString());
  }

  // Map Apple Music genres to common format (similar to Spotify mapping)
  mapAppleMusicGenres(appleMusicGenres: string[]): string[] {
    const genreMapping: Record<string, string> = {
      // Direct mappings
      Alternative: "alternative",
      Blues: "blues",
      Classical: "classical",
      Country: "country",
      Dance: "dance",
      Electronic: "electronic",
      Folk: "folk",
      Funk: "funk",
      "Hip-Hop/Rap": "hip-hop",
      Jazz: "jazz",
      Latin: "latin",
      Metal: "metal",
      Pop: "pop",
      "R&B/Soul": "r-n-b",
      Reggae: "reggae",
      Rock: "rock",
      World: "world-music",

      // Apple Music specific mappings
      "Singer/Songwriter": "folk",
      "Indie Rock": "indie",
      "Indie Pop": "indie-pop",
      "Hard Rock": "rock",
      Punk: "punk",
      House: "house",
      Techno: "techno",
      Trance: "trance",
      Ambient: "ambient",
      "New Age": "ambient",
      Soundtrack: "instrumental",
      Instrumental: "instrumental",
      Gospel: "gospel",
      Christian: "gospel",
      Reggaeton: "latin",
      Salsa: "latin",
      Bachata: "latin",
      Merengue: "latin",
      Cumbia: "latin",
    };

    const mappedGenres: string[] = [];

    for (const genre of appleMusicGenres) {
      const normalized = genre.trim();

      if (genreMapping[normalized]) {
        const mapped = genreMapping[normalized];
        if (!mappedGenres.includes(mapped)) {
          mappedGenres.push(mapped);
        }
      } else {
        // Try partial matching
        const lowerGenre = normalized.toLowerCase();
        for (const [key, value] of Object.entries(genreMapping)) {
          if (
            lowerGenre.includes(key.toLowerCase()) ||
            key.toLowerCase().includes(lowerGenre)
          ) {
            if (!mappedGenres.includes(value)) {
              mappedGenres.push(value);
              break;
            }
          }
        }
      }
    }

    return mappedGenres.slice(0, 4); // Limit to 4 genres
  }
}

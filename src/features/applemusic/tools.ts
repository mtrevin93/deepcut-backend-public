import { AppleMusicService } from "./services.js";
import {
  AppleMusicCredentials,
  AppleMusicSong,
  AppleMusicLibrarySong,
} from "./types.js";

export interface AppleMusicUserData {
  profile?: {
    id: string;
    handle?: string;
  };
  library_songs: AppleMusicLibrarySong[];
  library_playlists: any[];
  recommendations: any[];
  stats: {
    favorite_genres: Record<string, number>;
    top_artists: Record<string, number>;
    total_tracks: number;
    total_playlists: number;
  };
  raw_data?: {
    library_songs: AppleMusicLibrarySong[];
    library_playlists: any[];
    recommendations: any[];
  };
}

export class AppleMusicDataFetcher {
  private appleMusic: AppleMusicService;

  constructor(credentials: AppleMusicCredentials) {
    this.appleMusic = new AppleMusicService(credentials);
  }

  async fetchUserData(userToken: string): Promise<AppleMusicUserData> {
    console.log("🍎 Starting Apple Music data fetch...");

    try {
      // Fetch user profile
      let profile;
      try {
        profile = await this.appleMusic.getUserProfile(userToken);
        console.log("✅ User profile fetched");
      } catch (error) {
        console.warn("⚠️ Could not fetch user profile:", error);
        profile = undefined;
      }

      // Fetch library songs (reduced to 50 for faster processing)
      let librarySongs: AppleMusicLibrarySong[] = [];
      try {
        librarySongs = await this.appleMusic.getUserLibrarySongs(userToken, {
          limit: 50, // Reduced from 100 to 50
          include: "catalog", // Reduced includes to speed up API calls
        });
        console.log(`✅ Fetched ${librarySongs.length} library songs`);
      } catch (error) {
        console.warn("⚠️ Could not fetch library songs:", error);
      }

      // Fetch library playlists (reduced to 25)
      let libraryPlaylists: any[] = [];
      try {
        libraryPlaylists = await this.appleMusic.getUserLibraryPlaylists(
          userToken,
          {
            limit: 25, // Reduced from 50 to 25
          }
        );
        console.log(`✅ Fetched ${libraryPlaylists.length} library playlists`);
      } catch (error) {
        console.warn("⚠️ Could not fetch library playlists:", error);
      }

      // Fetch recommendations (reduced to 10)
      let recommendations: any[] = [];
      try {
        recommendations = await this.appleMusic.getRecommendations(
          userToken,
          10 // Reduced from 20 to 10
        );
        console.log(`✅ Fetched ${recommendations.length} recommendations`);
      } catch (error) {
        console.warn("⚠️ Could not fetch recommendations:", error);
      }

      // Analyze the data to extract stats
      const stats = this.analyzeUserData(
        librarySongs,
        libraryPlaylists,
        recommendations
      );

      const userData: AppleMusicUserData = {
        profile: profile
          ? {
              id: profile.id,
              handle: profile.attributes.handle,
            }
          : undefined,
        library_songs: librarySongs.slice(0, 20), // Only keep first 20 for analysis
        library_playlists: libraryPlaylists.slice(0, 10), // Only keep first 10
        recommendations: recommendations.slice(0, 5), // Only keep first 5
        stats,
        raw_data: {
          library_songs: librarySongs,
          library_playlists: libraryPlaylists,
          recommendations,
        },     
       };

      console.log("🍎 Apple Music data fetch completed successfully");
      console.log(
        `📊 Stats: ${stats.total_tracks} tracks, ${
          Object.keys(stats.favorite_genres).length
        } genres, ${Object.keys(stats.top_artists).length} artists`
      );

      return userData;
    } catch (error) {
      console.error("❌ Error fetching Apple Music data:", error);
      throw new Error(
        `Failed to fetch Apple Music data: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  private analyzeUserData(
    librarySongs: AppleMusicLibrarySong[],
    libraryPlaylists: any[],
    recommendations: any[]
  ) {
    const genreCounts: Record<string, number> = {};
    const artistCounts: Record<string, number> = {};

    // Analyze library songs
    librarySongs.forEach((song) => {
      // Count genres
      if (song.attributes.genreNames) {
        song.attributes.genreNames.forEach((genre) => {
          genreCounts[genre] = (genreCounts[genre] || 0) + 1;
        });
      }

      // Count artists
      if (song.attributes.artistName) {
        artistCounts[song.attributes.artistName] =
          (artistCounts[song.attributes.artistName] || 0) + 1;
      }
    });

    // Also analyze recommendations for additional genre/artist data
    recommendations.forEach((rec) => {
      if (rec.relationships?.contents?.data) {
        rec.relationships.contents.data.forEach((item: any) => {
          if (item.type === "songs" && item.attributes) {
            // Count genres from recommendations
            if (item.attributes.genreNames) {
              item.attributes.genreNames.forEach((genre: string) => {
                genreCounts[genre] = (genreCounts[genre] || 0) + 0.5; // Weight recommendations less
              });
            }

            // Count artists from recommendations
            if (item.attributes.artistName) {
              artistCounts[item.attributes.artistName] =
                (artistCounts[item.attributes.artistName] || 0) + 0.5;
            }
          }
        });
      }
    });

    // Sort and limit results
    const sortedGenres = Object.keys(genreCounts)
      .sort((a, b) => genreCounts[b] - genreCounts[a])
      .slice(0, 20);

    const sortedArtists = Object.keys(artistCounts)
      .sort((a, b) => artistCounts[b] - artistCounts[a])
      .slice(0, 30);

    // Create final genre and artist objects
    const favoriteGenres: Record<string, number> = {};
    sortedGenres.forEach((genre) => {
      favoriteGenres[genre] = Math.round(genreCounts[genre]);
    });

    const topArtists: Record<string, number> = {};
    sortedArtists.forEach((artist) => {
      topArtists[artist] = Math.round(artistCounts[artist]);
    });

    return {
      favorite_genres: favoriteGenres,
      top_artists: topArtists,
      total_tracks: librarySongs.length,
      total_playlists: libraryPlaylists.length,
    };
  }

  // Helper method to convert Apple Music data to a format compatible with existing playlist generation
  static convertToPlaylistGenerationFormat(
    appleMusicData: AppleMusicUserData
  ): {
    favorite_genres?: string[];
    top_tracks?: Array<{
      name: string;
      artist: string;
      genre?: string;
    }>;
    apple_music_profile?: any;
    apple_music_data?: AppleMusicUserData;
  } {
    const favoriteGenres = Object.keys(appleMusicData.stats.favorite_genres)
      .sort(
        (a, b) =>
          appleMusicData.stats.favorite_genres[b] -
          appleMusicData.stats.favorite_genres[a]
      )
      .slice(0, 10);

    const topTracks = appleMusicData.library_songs.slice(0, 20).map((song) => ({
      name: song.attributes.name,
      artist: song.attributes.artistName,
      genre: song.attributes.genreNames?.[0],
    }));

    return {
      favorite_genres: favoriteGenres,
      top_tracks: topTracks,
      apple_music_profile: appleMusicData.profile,
      apple_music_data: appleMusicData,
    };
  }

  // Method to blend Spotify and Apple Music data
  static blendMusicData(
    spotifyData?: any,
    appleMusicData?: AppleMusicUserData
  ): {
    favorite_genres?: string[];
    top_tracks?: Array<{
      name: string;
      artist: string;
      genre?: string;
      source?: "spotify" | "apple_music";
    }>;
    blended_stats?: {
      total_spotify_tracks?: number;
      total_apple_music_tracks?: number;
      common_genres?: string[];
      common_artists?: string[];
    };
  } {
    const blendedGenres: Record<string, number> = {};
    const blendedTracks: Array<{
      name: string;
      artist: string;
      genre?: string;
      source: "spotify" | "apple_music";
    }> = [];

    // Combine Spotify data
    if (spotifyData?.stats?.favorite_genres) {
      Object.entries(spotifyData.stats.favorite_genres).forEach(
        ([genre, count]) => {
          blendedGenres[genre] =
            (blendedGenres[genre] || 0) + (count as number);
        }
      );
    }

    if (spotifyData?.top_tracks) {
      spotifyData.top_tracks.slice(0, 15).forEach((track: any) => {
        if (track.name && track.artists?.[0]?.name) {
          blendedTracks.push({
            name: track.name,
            artist: track.artists[0].name,
            genre: track.album?.genres?.[0],
            source: "spotify",
          });
        }
      });
    }

    // Combine Apple Music data
    if (appleMusicData?.stats?.favorite_genres) {
      Object.entries(appleMusicData.stats.favorite_genres).forEach(
        ([genre, count]) => {
          blendedGenres[genre] = (blendedGenres[genre] || 0) + count;
        }
      );
    }

    if (appleMusicData?.library_songs) {
      appleMusicData.library_songs.slice(0, 15).forEach((song) => {
        blendedTracks.push({
          name: song.attributes.name,
          artist: song.attributes.artistName,
          genre: song.attributes.genreNames?.[0],
          source: "apple_music",
        });
      });
    }

    // Sort genres by combined count
    const sortedGenres = Object.keys(blendedGenres)
      .sort((a, b) => blendedGenres[b] - blendedGenres[a])
      .slice(0, 15);

    // Find common elements
    const spotifyGenres = spotifyData?.stats?.favorite_genres
      ? Object.keys(spotifyData.stats.favorite_genres)
      : [];
    const appleMusicGenres = appleMusicData?.stats?.favorite_genres
      ? Object.keys(appleMusicData.stats.favorite_genres)
      : [];
    const commonGenres = spotifyGenres.filter((genre) =>
      appleMusicGenres.includes(genre)
    );

    const spotifyArtists = spotifyData?.stats?.top_artists
      ? Object.keys(spotifyData.stats.top_artists)
      : [];
    const appleMusicArtists = appleMusicData?.stats?.top_artists
      ? Object.keys(appleMusicData.stats.top_artists)
      : [];
    const commonArtists = spotifyArtists.filter((artist) =>
      appleMusicArtists.includes(artist)
    );

    return {
      favorite_genres: sortedGenres,
      top_tracks: blendedTracks,
      blended_stats: {
        total_spotify_tracks: spotifyData?.top_tracks?.length || 0,
        total_apple_music_tracks: appleMusicData?.library_songs?.length || 0,
        common_genres: commonGenres,
        common_artists: commonArtists,
      },
    };
  }
}


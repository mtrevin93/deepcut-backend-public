import { openai } from "@ai-sdk/openai";
import { generateObject } from "ai";
import { z } from "zod";
import { secrets } from "../config.js";
import { Database } from "../database/client.js";

export interface UserMetadata {
  id: string;
  display_name: string | null;
  email: string | null;
  country: string | null;
  product: string | null;
  followers_count: number;
  spotify_profile_url: string | null;
  metadata?: {
    favorite_genres?: string[];
    top_tracks?: Array<{
      name: string;
      artist: string;
      genre?: string;
    }>;
    spotify_profile?: any;
    spotify_data?: any;
  };
}

export interface UserPlaylistPromptRequest {
  users: UserMetadata[];
  context?: string; // Optional context about the group or occasion
}

export interface UserPlaylistPromptResult {
  prompt: string;
  reasoning: string;
  userAnalysis: {
    commonCountries: string[];
    productTypes: string[];
    followerRanges: string[];
    groupSize: number;
  };
}

export class UserPlaylistGenerationService {
  constructor() {
    const apiKey = secrets.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OpenAI API key not configured");
    }
  }

  // Zod schema for user playlist prompt generation
  private userPromptSchema = z.object({
    prompt: z
      .string()
      .describe(
        "The creative playlist prompt that will be used for music generation"
      ),
    reasoning: z
      .string()
      .describe(
        "Detailed explanation of how this prompt serves the user's request while incorporating their listening preferences"
      ),
  });

  async generatePlaylistPromptFromUsers(
    request: UserPlaylistPromptRequest
  ): Promise<UserPlaylistPromptResult> {
    const { users, context } = request;

    if (!users || users.length === 0) {
      throw new Error("At least one user is required");
    }

    // Analyze user metadata
    const userAnalysis = this.analyzeUserGroup(users);

    // Create AI prompt to generate playlist prompt
    const systemPrompt = this.createSystemPrompt();
    const userPrompt = this.createUserPrompt(users, userAnalysis, context);

    console.log(`🤖 Generating playlist prompt for ${users.length} users`);

    try {
      const result = await generateObject({
        model: openai("gpt-4o"),
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        schema: this.userPromptSchema,
      });

      return {
        prompt: result.object.prompt,
        reasoning: result.object.reasoning,
        userAnalysis,
      };
    } catch (error) {
      console.error("❌ OpenAI API error:", error);
      throw new Error(
        `Failed to generate playlist prompt: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  // Fisher-Yates shuffle algorithm to randomize arrays
  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  private analyzeUserGroup(users: UserMetadata[]) {
    const countries = users
      .map((u) => u.country)
      .filter(Boolean)
      .reduce((acc: Record<string, number>, country) => {
        acc[country!] = (acc[country!] || 0) + 1;
        return acc;
      }, {});

    const products = users
      .map((u) => u.product)
      .filter(Boolean)
      .reduce((acc: Record<string, number>, product) => {
        acc[product!] = (acc[product!] || 0) + 1;
        return acc;
      }, {});

    const followerCounts = users.map((u) => u.followers_count);
    const avgFollowers =
      followerCounts.reduce((a, b) => a + b, 0) / followerCounts.length;

    // Categorize follower ranges
    const followerRanges = followerCounts.map((count) => {
      if (count < 50) return "casual-listener";
      if (count < 200) return "social-sharer";
      if (count < 1000) return "music-enthusiast";
      if (count < 5000) return "influencer";
      return "power-user";
    });

    const uniqueRanges = [...new Set(followerRanges)];

    // Log user metadata to understand what we're working with
    console.log("🔍 USER METADATA DEBUG:");
    users.forEach((user, index) => {
      console.log(`User ${index + 1} (${user.display_name}):`, {
        hasMetadata: !!user.metadata,
        hasSpotifyData: !!user.metadata?.spotify_data,
        hasFavoriteGenres: !!(
          user.metadata?.spotify_data?.stats?.favorite_genres ||
          (user.metadata?.favorite_genres &&
            user.metadata.favorite_genres.length > 0)
        ),
        hasTopTracks: !!(
          user.metadata?.spotify_data?.top_tracks ||
          (user.metadata?.top_tracks && user.metadata.top_tracks.length > 0)
        ),
        genreCount: user.metadata?.spotify_data?.stats?.favorite_genres
          ? Object.keys(user.metadata.spotify_data.stats.favorite_genres).length
          : 0,
        trackCount: user.metadata?.spotify_data?.top_tracks
          ? user.metadata.spotify_data.top_tracks.length
          : 0,
      });
    });

    // Extract individual user data (keep separate for AI reasoning)
    const individualUserData: Array<{
      userId: string;
      displayName: string;
      genres: string[];
      topTracks: Array<{ name: string; artist: string }>;
    }> = [];

    // Also collect combined data for overall analysis
    const allFavoriteGenres: string[] = [];

    users.forEach((user) => {
      const userGenres: string[] = [];
      const userTracks: Array<{ name: string; artist: string }> = [];

      // Extract genres for this user
      if (user.metadata?.spotify_data?.stats?.favorite_genres) {
        const genreObj = user.metadata.spotify_data.stats.favorite_genres;
        // Get top genres for this user (sorted by count)
        const sortedGenres = Object.keys(genreObj)
          .sort((a, b) => genreObj[b] - genreObj[a])
          .slice(0, 10); // Top 10 genres per user

        userGenres.push(...sortedGenres);

        // Also add to combined array with weighting
        Object.keys(genreObj).forEach((genre) => {
          const count = genreObj[genre];
          for (let i = 0; i < count; i++) {
            allFavoriteGenres.push(genre);
          }
        });
      }
      // Fallback: check for direct favorite_genres array
      else if (
        user.metadata?.favorite_genres &&
        Array.isArray(user.metadata.favorite_genres)
      ) {
        userGenres.push(...user.metadata.favorite_genres);
        allFavoriteGenres.push(...user.metadata.favorite_genres);
      }

      // Extract tracks for this user
      if (
        user.metadata?.spotify_data?.top_tracks &&
        Array.isArray(user.metadata.spotify_data.top_tracks)
      ) {
        const spotifyTracks = user.metadata.spotify_data.top_tracks.slice(
          0,
          10
        ); // Top 10 tracks per user
        spotifyTracks.forEach((track: any) => {
          if (
            track &&
            track.name &&
            track.artists &&
            track.artists.length > 0
          ) {
            const artistName = track.artists[0].name;
            userTracks.push({ name: track.name, artist: artistName });
          }
        });
      }
      // Fallback: check for direct top_tracks array
      else if (
        user.metadata?.top_tracks &&
        Array.isArray(user.metadata.top_tracks)
      ) {
        const directTracks = user.metadata.top_tracks.slice(0, 10);
        directTracks.forEach((track) => {
          if (track && track.name && track.artist) {
            userTracks.push({ name: track.name, artist: track.artist });
          }
        });
      }

      // Store individual user data
      individualUserData.push({
        userId: user.id,
        displayName: user.display_name || "Anonymous",
        genres: userGenres,
        topTracks: userTracks,
      });
    });

    // Keep combined data for overall statistics (but don't randomize)
    const combinedGenres = [...allFavoriteGenres];

    // Count combined genres for overall statistics
    const genreCounts = combinedGenres.reduce(
      (acc: Record<string, number>, genre) => {
        acc[genre] = (acc[genre] || 0) + 1;
        return acc;
      },
      {}
    );

    const topGenres = Object.keys(genreCounts)
      .sort((a, b) => genreCounts[b] - genreCounts[a])
      .slice(0, 8);

    // Extract all artists for overall statistics
    const allTopArtists: string[] = [];
    individualUserData.forEach((userData) => {
      userData.topTracks.forEach((track) => {
        allTopArtists.push(track.artist);
      });
    });

    const artistCounts = allTopArtists.reduce(
      (acc: Record<string, number>, artist) => {
        acc[artist] = (acc[artist] || 0) + 1;
        return acc;
      },
      {}
    );

    const topArtists = Object.keys(artistCounts)
      .sort((a, b) => artistCounts[b] - artistCounts[a])
      .slice(0, 10);

    // Log individual user data and combined statistics
    console.log("🎵 INDIVIDUAL USER MUSIC DATA:");
    individualUserData.forEach((userData, index) => {
      console.log(`👤 User ${index + 1} (${userData.displayName}):`);
      console.log(
        `  🎼 Top Genres (${userData.genres.length}):`,
        userData.genres.slice(0, 5)
      );
      console.log(
        `  🎵 Top Tracks (${userData.topTracks.length}):`,
        userData.topTracks.slice(0, 3).map((t) => `"${t.name}" by ${t.artist}`)
      );
    });

    console.log("\n📊 COMBINED GROUP STATISTICS:");
    console.log("🎯 Most Common Genres:", topGenres);
    console.log("🎸 Most Common Artists:", topArtists);
    console.log(`📈 Total Unique Genres: ${Object.keys(genreCounts).length}`);
    console.log(`📈 Total Unique Artists: ${Object.keys(artistCounts).length}`);

    return {
      commonCountries: Object.keys(countries).sort(
        (a, b) => countries[b] - countries[a]
      ),
      productTypes: Object.keys(products).sort(
        (a, b) => products[b] - products[a]
      ),
      followerRanges: uniqueRanges,
      groupSize: users.length,
      averageFollowers: Math.round(avgFollowers),
      favoriteGenres: topGenres,
      topArtists: topArtists,
      totalTopTracks: individualUserData.reduce(
        (sum, user) => sum + user.topTracks.length,
        0
      ),
      // Include individual user data for AI reasoning
      individualUserData: individualUserData,
      totalUniqueGenres: Object.keys(genreCounts).length,
      totalUniqueArtists: Object.keys(artistCounts).length,
    };
  }

  private createSystemPrompt(): string {
    return `You are an expert music curator who specializes in creating personalized playlist prompts that fulfill user requests while incorporating their listening history.

PRIORITY HIERARCHY:
1. PRIMARY: The user's specific request/context (this is the main goal)
2. SECONDARY: Users' listening data (use this to enhance and personalize the request)
3. TERTIARY: Demographics (only as minor context)

Your approach should be:
- START with the user's request as the foundation
- ENHANCE the request using their listening data to make it more personalized
- BRIDGE any gaps between the request and their musical preferences creatively
- EXPLAIN how you're using their data to serve their request better
- FAVOR the user's request if there are conflicts with their listening history

For example:
- If they want "workout music" but love folk, find energetic folk or folk-rock that serves the workout purpose
- If they want "dinner party music" but prefer metal, find atmospheric or instrumental metal that works for dinner
- If they want "road trip music," use their favorite artists/genres to create the perfect road trip vibe

Generate prompts that are:
- FOCUSED on fulfilling the user's specific request
- PERSONALIZED using their actual listening data
- CREATIVE in connecting their preferences to their request
- EXPLANATORY about how you're balancing both elements

OUTPUT FORMAT:
You must respond with a valid JSON object:
{
  "prompt": "The creative playlist prompt that will be used for music generation",
  "reasoning": "Detailed explanation of how this prompt serves the user's request while incorporating their listening preferences"
}`;
  }

  private createUserPrompt(
    users: UserMetadata[],
    analysis: any,
    context?: string
  ): string {
    // Create detailed user descriptions using individual data
    const userDescriptions = analysis.individualUserData
      .map((userData: any, index: number) => {
        const originalUser = users[index];
        let description = `User ${index + 1} - ${userData.displayName}:
- Country: ${originalUser.country || "Unknown"}
- Spotify Product: ${originalUser.product || "Unknown"}
- Followers: ${originalUser.followers_count}`;

        // Add detailed music preferences
        if (userData.genres && userData.genres.length > 0) {
          description += `\n- Top Genres: ${userData.genres
            .slice(0, 6)
            .join(", ")}`;
        }

        if (userData.topTracks && userData.topTracks.length > 0) {
          const tracksList = userData.topTracks
            .slice(0, 5)
            .map((track: any) => `"${track.name}" by ${track.artist}`)
            .join(", ");
          description += `\n- Top Tracks: ${tracksList}`;
        }

        return description;
      })
      .join("\n\n");

    const contextSection = context ? `\nAdditional Context: ${context}` : "";

    // Build enhanced group analysis - show both individual and combined insights
    let groupAnalysisText = `Group Musical Analysis:`;

    // Individual user insights
    groupAnalysisText += `\n\nIndividual User Insights:`;
    analysis.individualUserData.forEach((userData: any, index: number) => {
      groupAnalysisText += `\n• ${userData.displayName}: Loves ${userData.genres
        .slice(0, 3)
        .join(", ")}`;
      if (userData.topTracks.length > 0) {
        const topArtists = [
          ...new Set(userData.topTracks.slice(0, 5).map((t: any) => t.artist)),
        ];
        groupAnalysisText += ` | Frequently plays ${topArtists
          .slice(0, 3)
          .join(", ")}`;
      }
    });

    // Combined group patterns
    if (analysis.favoriteGenres && analysis.favoriteGenres.length > 0) {
      groupAnalysisText += `\n\nSHARED GROUP PREFERENCES:`;
      groupAnalysisText += `\n- Most Common Genres: ${analysis.favoriteGenres.join(
        ", "
      )} (PRIORITIZE THESE)`;
    }

    if (analysis.topArtists && analysis.topArtists.length > 0) {
      groupAnalysisText += `\n- Artists Multiple Users Love: ${analysis.topArtists
        .slice(0, 8)
        .join(", ")} (BUILD FROM THESE)`;
    }

    if (analysis.totalTopTracks > 0) {
      groupAnalysisText += `\n- Total listening data: ${analysis.totalTopTracks} tracks from ${analysis.totalUniqueArtists} artists across ${analysis.totalUniqueGenres} genres`;
    }

    // Add demographic info as secondary
    groupAnalysisText += `\n\nSecondary Demographics:
- Countries: ${analysis.commonCountries.join(", ") || "Mixed"}
- Subscription types: ${analysis.productTypes.join(", ") || "Mixed"}
- Group size: ${analysis.groupSize}
- Engagement level: ${analysis.followerRanges.join(", ")}`;

    return `Create a personalized playlist prompt for this group of ${users.length} Spotify users.

PRIMARY FOCUS - User's Request:${contextSection}

SECONDARY CONTEXT - User Listening Data (use to inform and enhance the request):

${userDescriptions}

${groupAnalysisText}

INSTRUCTIONS:
1. PRIORITIZE the user's request/context above all else - this is the main theme
2. USE the listening data as SUPPORTING INFORMATION to enhance and personalize the request
3. If the user's request conflicts with listening data, FAVOR the user's request
4. EXPLAIN how you're using their listening data to make the user's request even better
5. REFERENCE specific users and their preferences to show personalization

REASONING APPROACH:
- Start with the user's request as the foundation
- Show how each user's listening data can enhance that request
- Explain any connections between the request and their musical preferences
- If there are gaps between the request and their data, bridge them creatively

EXAMPLE REASONING: "For this road trip playlist request, I'm building on Ross's love of folk storytelling (Leonard Cohen, Van Morrison) and User 2's indie sensibilities to create a journey that feels both adventurous and introspective..."

Make the prompt creative and personalized, ensuring the user's request is the star while their listening data provides the supporting cast.`;
  }
}

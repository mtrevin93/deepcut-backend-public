import { openai } from "@ai-sdk/openai";
import { generateObject, generateText } from "ai";
import { z } from "zod";

export interface MusicKeywords {
  genres: string[];
  artists: string[];
  moods: string[];
  eras: string[];
  styles: string[];
  instruments: string[];
  maxPopularity: number;
}

// Zod schema for structured music keyword extraction
const MusicKeywordsSchema = z.object({
  genres: z.array(z.string()).describe("Musical genres and subgenres"),
  artists: z
    .array(z.string())
    .describe("Specific artists mentioned or implied"),
  moods: z.array(z.string()).describe("Emotional qualities of the music"),
  eras: z.array(z.string()).describe("Time periods or decades"),
  styles: z.array(z.string()).describe("Musical styles and characteristics"),
  instruments: z.array(z.string()).describe("Key instruments or sounds"),
  maxPopularity: z
    .number()
    .min(0)
    .max(100)
    .describe(
      "Maximum Spotify popularity score (0-100) for filtering. Lower = more obscure. Use 30-50 for deep cuts, 60-80 for popular but not mainstream, 80+ for hits"
    ),
});

export interface SeedTrack {
  id: string;
  name: string;
  artist: string;
  genres: string[];
  popularity: number;
}

export interface AudioFeatureProfile {
  acousticness?: number;
  danceability?: number;
  energy?: number;
  instrumentalness?: number;
  liveness?: number;
  loudness?: number;
  speechiness?: number;
  tempo?: number;
  valence?: number;
}

export class MusicIntelligenceService {
  // No need to store API key - AI SDK handles it via environment
  constructor() {}

  // Extract music keywords from user prompt using AI SDK
  async extractMusicKeywords(
    userPrompt: string,
    playlistName: string
  ): Promise<any> {
    try {
      console.log("🤖 Extracting music keywords using AI SDK...");

      const result = await generateObject({
        model: openai("gpt-4o-mini"),
        schema: MusicKeywordsSchema,
        prompt: `Extract music keywords from this request to help find similar songs.

User request: "${userPrompt}"
Playlist name: "${playlistName}"

Extract: genres, artists, moods, eras, styles, instruments

For popularity level (0-100):
- "deep cuts" / "hidden gems" = 30-50
- "lesser known" / "indie" = 40-60  
- "popular" / "hits" = 70-90
- Default: 50

For artist-specific requests, include the artist and set appropriate popularity level.`,
        temperature: 0.3,
      });

      const keywords = result.object;
      console.log(`🎵 Extracted music keywords:`, keywords);

      return keywords as any;
    } catch (error) {
      console.error("❌ Music keyword extraction failed:", error);

      // Fallback keyword extraction
      return this.fallbackKeywordExtraction(userPrompt, playlistName);
    }
  }

  // Simple fallback - just return basic defaults and let Spotify search handle it
  private fallbackKeywordExtraction(
    userPrompt: string,
    playlistName: string
  ): any {
    console.log(`🔄 Using fallback keyword extraction`);

    // Extract any obvious words that might be genres/artists
    const text = `${userPrompt} ${playlistName}`.toLowerCase();
    const words = text.split(/\s+/).filter((word) => word.length > 2);

    return {
      genres: words.slice(0, 3), // Just use the first few words as potential genres
      artists: [],
      moods: [],
      eras: [],
      styles: [],
      instruments: [],
      maxPopularity: 50, // Default moderate obscurity
    };
  }

  // Generate optimized search prompt using AI SDK
  async generateOptimizedSearchPrompt(userPrompt: string): Promise<string> {
    try {
      console.log("🎯 Generating optimized search prompt using AI SDK...");

      const result = await generateText({
        model: openai("gpt-4o-mini"),
        prompt: `Convert this request into a simple Spotify search query (2-4 words):

"${userPrompt}"

Examples:
- "Beatles deep cuts" → "Beatles"
- "underground electronic" → "underground electronic"  
- "chill hip hop" → "chill hip hop"

Search query:`,
        temperature: 0.3,
      });

      const optimizedQuery = result.text.trim().replace(/['"]/g, "");
      console.log(`🎯 Optimized search query: "${optimizedQuery}"`);

      return optimizedQuery;
    } catch (error) {
      console.error("❌ Optimized search prompt generation failed:", error);

      // Simple fallback - extract key words
      const words = userPrompt.toLowerCase().split(/\s+/);
      const genres = [
        "reggaeton",
        "hip hop",
        "electronic",
        "indie",
        "rock",
        "pop",
        "jazz",
        "classical",
      ];
      const foundGenre = genres.find((genre) =>
        userPrompt.toLowerCase().includes(genre)
      );

      return foundGenre || words.slice(0, 2).join(" ");
    }
  }

  // Validate if tracks match the user's request using AI SDK
  async validateTracksMatch(tracks: any[], userPrompt: string): Promise<any[]> {
    console.log(`🔍 Filtering ${tracks.length} tracks for: "${userPrompt}"`);

    // For artist-specific requests, filter by exact artist match
    if (userPrompt.toLowerCase().includes("beatles")) {
      const beatlesTracks = tracks.filter((track) =>
        track.artists?.some((artist: any) =>
          artist.name.toLowerCase().includes("beatles")
        )
      );
      console.log(
        `✅ Found ${beatlesTracks.length} Beatles tracks out of ${tracks.length}`
      );
      return beatlesTracks;
    }

    // Add more artist filters as needed
    const artistKeywords = ["bad bunny", "taylor swift", "drake", "kanye"];
    for (const artistName of artistKeywords) {
      if (userPrompt.toLowerCase().includes(artistName)) {
        const artistTracks = tracks.filter((track) =>
          track.artists?.some((artist: any) =>
            artist.name.toLowerCase().includes(artistName)
          )
        );
        console.log(`✅ Found ${artistTracks.length} ${artistName} tracks`);
        return artistTracks;
      }
    }

    // For genre requests, return all tracks (let popularity filtering handle it)
    console.log(
      `✅ Keeping all ${tracks.length} tracks for genre-based request`
    );
    return tracks;
  }

  // Generate search queries using AI SDK
  async generateSpotifySearchQueries(
    keywords: any,
    userPrompt: string
  ): Promise<string[]> {
    try {
      console.log("🔍 Generating search queries using AI SDK...");

      const SearchQueriesSchema = z.object({
        queries: z
          .array(z.string())
          .min(5)
          .max(12)
          .describe("Diverse Spotify search queries to find relevant music"),
      });

      const result = await generateObject({
        model: openai("gpt-4o-mini"),
        schema: SearchQueriesSchema,
        prompt: `Generate simple Spotify search queries to find music. Use SHORT, DIRECT terms that Spotify search understands.

USER REQUEST: "${userPrompt}"
KEYWORDS: ${JSON.stringify(keywords)}

RULES:
- Use 1-3 words per query maximum
- Focus on genres and simple descriptors
- NO full sentences or complex phrases
- NO words like "playlist", "songs", "tracks", "music"
- Include artist names if they're mentioned - Bad Bunny is fine too!
- Mix broad and specific genre terms

GOOD EXAMPLES:
- "reggaeton", "Bad Bunny", "latin trap", "urbano", "perreo"
- "indie latin", "alternative", "indie rock", "indie pop"
- "electronic", "house", "techno", "ambient"

BAD EXAMPLES:
- "generate a bad bunny inspired playlist" (too long)
- "underrated reggaeton artists" (too descriptive)
- "hidden gems in reggaeton" (too complex)

Generate 8-10 SHORT search terms:`,
        temperature: 0.7,
      });

      const queries = result.object.queries;
      console.log(`🔍 Generated ${queries.length} AI search queries:`, queries);

      return queries;
    } catch (error) {
      console.error("❌ AI search query generation failed:", error);

      // Simple fallback
      return [
        userPrompt,
        ...keywords.genres.slice(0, 3),
        ...keywords.artists.slice(0, 2),
        ...keywords.moods.slice(0, 2),
      ].filter((q) => q && q.length > 1);
    }
  }

  // Generate similar track queries using AI SDK
  async generateSimilarTrackQueries(seedTracks: any[]): Promise<string[]> {
    try {
      console.log("🔍 Generating similar track queries using AI SDK...");

      const SimilarQueriesSchema = z.object({
        queries: z
          .array(z.string())
          .min(3)
          .max(10)
          .describe("Search queries to find music similar to the seed tracks"),
      });

      const trackInfo = seedTracks.slice(0, 5).map((track) => ({
        artist: track.artists?.[0]?.name,
        name: track.name,
        popularity: track.popularity,
      }));

      const result = await generateObject({
        model: openai("gpt-4o-mini"),
        schema: SimilarQueriesSchema,
        prompt: `Generate SHORT Spotify search terms to find similar music to these tracks.

SEED TRACKS: ${JSON.stringify(trackInfo)}

RULES:
- Use 1-2 words per query maximum
- Focus on artist names and genres only
- NO descriptive phrases or sentences
- Extract the main genre/style from each track

EXAMPLES:
- Seeds: "Bad Bunny - Dakiti" → ["reggaeton", "Bad Bunny", "urbano", "J Balvin", "Ozuna"]
- Seeds: "Tame Impala - The Less I Know" → ["Tame Impala", "psychedelic", "indie", "MGMT"]

Generate SHORT search terms:`,
        temperature: 0.6,
      });

      const queries = result.object.queries;
      console.log(
        `🔍 Generated ${queries.length} AI similar track queries:`,
        queries
      );

      return queries;
    } catch (error) {
      console.error("❌ AI similar track query generation failed:", error);

      // Simple fallback
      return seedTracks
        .slice(0, 5)
        .map((track) => track.artists?.[0]?.name)
        .filter(Boolean);
    }
  }

  // Create audio feature profile using AI SDK (if needed for advanced matching)
  async createAudioFeatureProfile(keywords: any): Promise<AudioFeatureProfile> {
    try {
      console.log("🎛️ Generating audio feature profile using AI SDK...");

      const AudioProfileSchema = z.object({
        danceability: z
          .number()
          .min(0)
          .max(1)
          .optional()
          .describe("How suitable for dancing (0-1)"),
        energy: z
          .number()
          .min(0)
          .max(1)
          .optional()
          .describe("Intensity and power (0-1)"),
        valence: z
          .number()
          .min(0)
          .max(1)
          .optional()
          .describe("Musical positivity (0-1)"),
        acousticness: z
          .number()
          .min(0)
          .max(1)
          .optional()
          .describe("Acoustic vs electronic (0-1)"),
        instrumentalness: z
          .number()
          .min(0)
          .max(1)
          .optional()
          .describe("Vocal vs instrumental (0-1)"),
        tempo: z
          .number()
          .min(50)
          .max(200)
          .optional()
          .describe("Beats per minute"),
      });

      const result = await generateObject({
        model: openai("gpt-4o-mini"),
        schema: AudioProfileSchema,
        prompt: `Create an audio feature profile for music matching based on these keywords.

KEYWORDS: ${JSON.stringify(keywords)}

INSTRUCTIONS:
- Only specify features that are clearly relevant to the request
- Use values between 0-1 for most features, 50-200 for tempo
- Leave features undefined if not clearly applicable
- Consider genre characteristics and mood requirements

EXAMPLES:
- Reggaeton: danceability: 0.8, energy: 0.7, tempo: 95
- Ambient: energy: 0.3, acousticness: 0.6, instrumentalness: 0.7
- Rock: energy: 0.8, acousticness: 0.1

Generate audio feature profile:`,
        temperature: 0.3,
      });

      const profile = result.object;
      console.log(`🎛️ Generated audio feature profile:`, profile);

      return profile;
    } catch (error) {
      console.error("❌ Audio feature profile generation failed:", error);
      return {}; // Return empty profile as fallback
    }
  }

  // Generate creative playlist name based on keywords using AI SDK
  async generatePlaylistName(
    keywords: any,
    userPrompt: string
  ): Promise<string> {
    try {
      console.log("🎨 Generating creative playlist name using AI SDK...");

      const result = await generateText({
        model: openai("gpt-4o-mini"),
        prompt: `Create a UNIQUE, clever playlist name that will be different every time. Be creative and inventive!

User request: "${userPrompt}"
Keywords: ${JSON.stringify(keywords)}

INSTRUCTIONS:
- Create a catchy, memorable name (2-4 words)
- Be creative, witty, and unique - avoid obvious combinations
- Use wordplay, metaphors, or clever references
- Consider the vibe and energy of the music
- Make it sound like a real playlist someone would save
- NEVER repeat common patterns - be original!

CREATIVE TECHNIQUES:
- Wordplay: "Reggae-ton of Fun", "Trap House Rules"
- Metaphors: "Midnight Frequencies", "Sonic Archaeology" 
- Emotions: "Velvet Rebellion", "Neon Nostalgia"
- Places/Vibes: "Underground Voltage", "Rooftop Confessions"
- Time/Mood: "3AM Discoveries", "Golden Hour Grooves"

EXAMPLES BY GENRE:
- Reggaeton: "Perreo Paradise", "Urban Jungle Fever", "Latin Lightning", "Dembow Dynasty"
- Indie: "Bedroom Revelations", "Coffee Shop Chronicles", "Analog Dreams", "Indie Archaeology"  
- Electronic: "Circuit Breakers", "Digital Detox", "Voltage Therapy", "Neon Pulse"
- Hip Hop: "Basement Bangers", "Cipher Sessions", "Raw Frequencies", "Underground Voltage"

Generate a UNIQUE, clever playlist name (Session: ${Date.now()
          .toString()
          .slice(-4)}):`,
        temperature: 0.9,
      });

      let playlistName = result.text.trim();

      if (playlistName) {
        playlistName = playlistName.replace(/^["']|["']$/g, ""); // Remove quotes
        console.log(`🎨 Generated playlist name: "${playlistName}"`);
        return playlistName;
      }

      throw new Error("No playlist name generated");
    } catch (error) {
      console.error("❌ Playlist name generation failed:", error);

      // Creative fallback name generation
      const primaryGenre = keywords.genres[0] || "Music";
      const primaryMood = keywords.moods[0] || "";
      const randomSuffix = Date.now().toString().slice(-3);

      const creativeSuffixes = [
        "Chronicles",
        "Sessions",
        "Frequencies",
        "Discoveries",
        "Vault",
        "Underground",
        "Collective",
        "Archive",
        "Laboratory",
        "Sanctuary",
      ];

      const creativePrefixes = [
        "Hidden",
        "Secret",
        "Midnight",
        "Neon",
        "Velvet",
        "Raw",
        "Electric",
        "Sonic",
        "Urban",
        "Digital",
      ];

      const randomSuffix2 =
        creativeSuffixes[Math.floor(Math.random() * creativeSuffixes.length)];
      const randomPrefix =
        creativePrefixes[Math.floor(Math.random() * creativePrefixes.length)];

      if (primaryMood && primaryGenre) {
        return `${randomPrefix} ${
          primaryGenre.charAt(0).toUpperCase() + primaryGenre.slice(1)
        } ${randomSuffix2}`;
      }

      return `${randomPrefix} ${
        primaryGenre.charAt(0).toUpperCase() + primaryGenre.slice(1)
      } ${randomSuffix2}`;
    }
  }
}

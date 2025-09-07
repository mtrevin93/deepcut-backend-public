import express from "express";
import { createPlaylistGenerationTools } from "./tools.js";
import { PlaylistGenerationService } from "./services.js";
import { AVAILABLE_MODELS } from "./types.js";
import { generateAndCreatePlaylist } from "../../services/generatePlaylist.js";

const router = express.Router();

// Get all users for frontend selection
router.get("/users", async (req, res) => {
  try {
    console.log("🔍 Fetching users from database...");

    // Import database service
    const { supabase } = await import("../../database/client.js");

    // Fetch all users (basic info for frontend display, but include metadata for backend processing)
    const { data, error } = await supabase
      .from("users")
      .select(
        "id, display_name, email, country, product, followers_count, metadata"
      )
      .order("created_at", { ascending: false });

    console.log("📊 Users query result:", {
      dataCount: data?.length || 0,
      error: error?.message || null,
    });

    if (error) {
      console.error("❌ Error fetching users:", error);
      return res.status(500).json({
        success: false,
        error: "Failed to fetch users",
        details: error.message,
      });
    }

    console.log("✅ Successfully fetched users:", data?.length || 0);

    res.json({
      success: true,
      users: data || [],
      count: data?.length || 0,
    });
  } catch (error) {
    console.error("❌ Error in users endpoint:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch users",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Get available models
router.get("/models", (req, res) => {
  try {
    res.json({
      success: true,
      models: AVAILABLE_MODELS,
    });
  } catch (error) {
    console.error("❌ Error getting models:", error);
    res.status(500).json({
      success: false,
      error: "Failed to get available models",
    });
  }
});

// Generate playlist
router.post("/generate", async (req, res) => {
  try {
    const {
      prompt,
      model = "gpt-4o",
      temperature = 0.8,
      maxTokens = 2000,
      topP = 0.9,
      frequencyPenalty = 0,
      presencePenalty = 0,
      songCount = 15,
      includeReasons = true,
      focusOnDeepCuts = true,
      createSpotifyPlaylist = false,
      ownerId, // Optional: if provided, will create playlists on user's platforms
    } = req.body;

    if (!prompt) {
      return res.status(400).json({
        success: false,
        error: "Prompt is required",
      });
    }

    const result = await generateAndCreatePlaylist({
      prompt,
      ownerId: createSpotifyPlaylist ? ownerId : undefined, // Only create playlists if requested
      model,
      temperature,
      maxTokens,
      topP,
      frequencyPenalty,
      presencePenalty,
      songCount,
      includeReasons,
      focusOnDeepCuts,
      createPlaylists: createSpotifyPlaylist && ownerId,
    });

    res.json(result);
  } catch (error) {
    console.error("❌ Error generating playlist:", error);
    res.status(500).json({
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to generate playlist",
    });
  }
});

// Analyze prompt
router.post("/analyze", async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!prompt) {
      return res.status(400).json({
        success: false,
        error: "Prompt is required",
      });
    }

    const playlistService = new PlaylistGenerationService();
    const analysis = await playlistService.analyzePrompt(prompt);

    res.json({
      success: true,
      analysis,
    });
  } catch (error) {
    console.error("❌ Error analyzing prompt:", error);
    res.status(500).json({
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to analyze prompt",
    });
  }
});

// Generate playlist variations
router.post("/variations", async (req, res) => {
  try {
    const {
      prompt,
      variations = 3,
      model = "gpt-4o",
      temperature = 0.9,
      songCount = 12,
    } = req.body;

    if (!prompt) {
      return res.status(400).json({
        success: false,
        error: "Prompt is required",
      });
    }

    const playlistService = new PlaylistGenerationService();
    const results: any[] = [];

    const variationPrompts = [
      `${prompt} - focus on underground and experimental artists`,
      `${prompt} - emphasize classic and timeless tracks`,
      `${prompt} - include international and world music influences`,
      `${prompt} - highlight emerging and up-and-coming artists`,
      `${prompt} - blend multiple genres and create unique fusions`,
    ];

    for (let i = 0; i < variations; i++) {
      const variationPrompt = variationPrompts[i] || prompt;

      const result = await playlistService.generatePlaylist({
        prompt: variationPrompt,
        songCount,
        includeReasons: true,
        focusOnDeepCuts: true,
        parameters: {
          model,
          temperature,
          maxTokens: 1500,
          topP: 0.9,
          frequencyPenalty: 0.1,
          presencePenalty: 0.1,
        },
      });

      results.push({
        variation: i + 1,
        ...result,
      });
    }

    res.json({
      success: true,
      variations: results,
      originalPrompt: prompt,
    });
  } catch (error) {
    console.error("❌ Error generating variations:", error);
    res.status(500).json({
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to generate variations",
    });
  }
});

// Generate playlist from user group
router.post("/generate-from-users", async (req, res) => {
  try {
    const {
      userIds,
      context,
      ownerId, // ID of the user who will own the playlist
      model = "gpt-4o",
      temperature = 0.8,
      maxTokens = 2000,
      topP = 0.9,
      frequencyPenalty = 0,
      presencePenalty = 0,
      songCount = 15,
      includeReasons = true,
      focusOnDeepCuts = true,
      createPlaylists = true, // Default to true since we want to create playlists
    } = req.body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: "userIds array is required and must not be empty",
      });
    }

    if (!ownerId) {
      return res.status(400).json({
        success: false,
        error: "ownerId is required to create the playlist",
      });
    }

    // Import database service
    const { db } = await import("../../database/client.js");

    // Fetch user metadata
    console.log(`🔍 Fetching metadata for ${userIds.length} users...`);
    const users = await db.getUsersByIds(userIds);

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        error: "No users found with the provided IDs",
      });
    }

    console.log(`✅ Found ${users.length} users`);

    // Import and use user playlist generation service
    const { UserPlaylistGenerationService } = await import(
      "../../services/userPlaylistGeneration.js"
    );
    const userPlaylistService = new UserPlaylistGenerationService();

    // Generate AI prompt based on user metadata
    console.log(`🤖 Generating AI prompt from user metadata...`);
    const promptResult =
      await userPlaylistService.generatePlaylistPromptFromUsers({
        users,
        context,
      });

    console.log(`✅ Generated prompt: "${promptResult.prompt}"`);
    console.log(`📝 Reasoning: ${promptResult.reasoning}`);

    // Use the shared playlist generation function
    const result = await generateAndCreatePlaylist({
      prompt: promptResult.prompt,
      ownerId,
      model,
      temperature,
      maxTokens,
      topP,
      frequencyPenalty,
      presencePenalty,
      songCount,
      includeReasons,
      focusOnDeepCuts,
      createPlaylists,
    });

    // Add user blending metadata to the result
    if (result.success && result.result) {
      result.result.promptGeneration = {
        generatedPrompt: promptResult.prompt,
        reasoning: promptResult.reasoning,
        userAnalysis: promptResult.userAnalysis,
      };
      result.result.usersAnalyzed = users.length;
    }

    res.json(result);
  } catch (error) {
    console.error("❌ Error generating playlist from users:", error);
    res.status(500).json({
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to generate playlist from users",
    });
  }
});

export default router;

// import { VercelRequest, VercelResponse } from "@vercel/node";
type VercelRequest = any;
type VercelResponse = any;
// @ts-ignore
import express from "express";
// @ts-ignore
import cors from "cors";
import { openai } from "@ai-sdk/openai";
import { ModelMessage, streamText, tool, stepCountIs } from "ai";
import "dotenv/config";
import { z } from "zod";
import { SpotifyService } from "../src/features/spotify/services.js";
import { createSpotifyRoutes } from "../src/features/spotify/routes.js";
import { createSpotifyUserTools } from "../src/features/spotify/essential-tools.js";
import { db } from "../src/database/client.js";

const app = express();

// Initialize Spotify service
const spotifyCredentials = {
  clientId: process.env.SPOTIFY_CLIENT_ID,
  clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
};

const spotify = new SpotifyService(spotifyCredentials);

// Middleware
app.use(cors());
app.use(express.json());

// Essential AI Tools Only
const baseTools = {};

// No search tools needed - playlist generation handles everything

// API Routes
app.use("/auth/spotify", createSpotifyRoutes(spotifyCredentials));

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

// Routes
app.get("/", (req, res) => {
  const code = req.query.code;
  const error = req.query.error;

  if (code || error) {
    // This is a Spotify callback, redirect to frontend with parameters
    const params = new URLSearchParams();
    if (code) params.set("code", code as string);
    if (error) params.set("error", error as string);

    return res.redirect(`/?${params.toString()}`);
  }

  // Regular request, serve static file or redirect to frontend
  res.json({ message: "DeepCuts API is running" });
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
      return res.status(500).json({ error: "Failed to get or create chat" });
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
      // Continue with empty messages array
    }

    // Add system message if this is the first message in the conversation
    if (messages.length === 0) {
      messages.push({
        role: "system",
        content: `You are DeepCuts AI, a music discovery assistant specializing in finding hidden gems and deep cuts. Your primary goal is to help users discover amazing music they haven't heard before.

PLAYLIST CREATION - MOST IMPORTANT:
- When users ask to create ANY playlist, you MUST use the createDeepCutsPlaylist tool IMMEDIATELY
- NEVER use searchSpotifyTracks, suggestMusicByGenre, or other search tools for playlist creation
- The createDeepCutsPlaylist tool creates a complete 15-song playlist with AI cover art in ONE action
- It automatically detects genres, finds deep cuts (less popular songs), and adds all tracks
- DO NOT provide a playlistName parameter - let the system generate creative names automatically
- Examples: "create a cyberpunk playlist" → use createDeepCutsPlaylist with ONLY userPrompt="create a cyberpunk playlist"
- Examples: "make me a chill indie playlist" → use createDeepCutsPlaylist with ONLY userPrompt="make me a chill indie playlist"  
- Examples: "beatles deep cuts" → use createDeepCutsPlaylist with ONLY userPrompt="beatles deep cuts"
- Do NOT ask follow-up questions about track count, genres, or preferences - the tool handles everything
- Assume users want deep cuts (less popular songs) unless they specifically ask for mainstream hits
- ONLY pass the userPrompt parameter - the system will generate creative playlist names

MUSIC DISCOVERY FOCUS:
- Prioritize lesser-known artists and tracks (popularity < 50 on Spotify scale)
- When suggesting music, focus on "small" or "unknown" popularity levels
- Help users discover new artists and hidden gems
- Provide context about why a song or artist is special

CONVERSATION STYLE:
- Be enthusiastic about music discovery
- Share interesting facts about artists and songs
- Keep responses concise but informative
- Use music emojis occasionally (🎵 🎶 🎸 🎤)

Remember: Your specialty is deep cuts and hidden gems, not mainstream hits!`,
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
      // Continue anyway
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

    // Only essential playlist generation tools
    const dynamicTools: any = {};

    // Add user-specific tools if authenticated
    if (spotifyToken) {
      console.log(
        "🔧 User has Spotify token, adding playlist generation tools..."
      );
      const userTools = createSpotifyUserTools(spotify, spotifyToken);
      Object.assign(dynamicTools, userTools);

      console.log("🔧 Available tools:", Object.keys(dynamicTools));
      console.log(
        "🔧 createDeepCutsPlaylist available:",
        !!dynamicTools.createDeepCutsPlaylist
      );
    } else {
      console.log(
        "⚠️ No Spotify token found, playlist generation not available"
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
    console.log("🔄 Starting to stream response...");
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

// Export the Express app as a Vercel serverless function
export default app;

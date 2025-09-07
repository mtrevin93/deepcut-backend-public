import { createClient } from "@supabase/supabase-js";

// Database types (same as backend)
export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          spotify_user_id: string | null;
          display_name: string | null;
          email: string | null;
          country: string | null;
          product: string | null;
          followers_count: number;
          spotify_profile_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          spotify_user_id?: string | null;
          display_name?: string | null;
          email?: string | null;
          country?: string | null;
          product?: string | null;
          followers_count?: number;
          spotify_profile_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          spotify_user_id?: string | null;
          display_name?: string | null;
          email?: string | null;
          country?: string | null;
          product?: string | null;
          followers_count?: number;
          spotify_profile_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      refresh_tokens: {
        Row: {
          id: string;
          user_id: string;
          spotify_refresh_token: string;
          expires_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          spotify_refresh_token: string;
          expires_at: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          spotify_refresh_token?: string;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      chats: {
        Row: {
          id: string;
          user_id: string;
          session_id: string;
          title: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          session_id: string;
          title?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          session_id?: string;
          title?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      messages: {
        Row: {
          id: string;
          chat_id: string;
          role: "user" | "assistant" | "system";
          content: string;
          metadata: any;
          created_at: string;
        };
        Insert: {
          id?: string;
          chat_id: string;
          role: "user" | "assistant" | "system";
          content: string;
          metadata?: any;
          created_at?: string;
        };
        Update: {
          id?: string;
          chat_id?: string;
          role?: "user" | "assistant" | "system";
          content?: string;
          metadata?: any;
          created_at?: string;
        };
      };
      playlists: {
        Row: {
          id: string;
          user_id: string;
          spotify_playlist_id: string;
          name: string;
          description: string | null;
          tracks_count: number;
          is_public: boolean;
          is_collaborative: boolean;
          spotify_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          spotify_playlist_id: string;
          name: string;
          description?: string | null;
          tracks_count?: number;
          is_public?: boolean;
          is_collaborative?: boolean;
          spotify_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          spotify_playlist_id?: string;
          name?: string;
          description?: string | null;
          tracks_count?: number;
          is_public?: boolean;
          is_collaborative?: boolean;
          spotify_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
    };
  };
}

// Get environment variables
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing Supabase environment variables. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file."
  );
}

// Create Supabase client
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

// Auth helper functions
export const auth = {
  // Sign in with Spotify (custom flow)
  async signInWithSpotify(
    spotifyUser: any,
    spotifyToken: string,
    refreshToken?: string,
    expiresIn?: number
  ) {
    try {
      // Create or update user in database
      const { data: user, error } = await supabase
        .from("users")
        .upsert(
          {
            spotify_user_id: spotifyUser.id,
            display_name: spotifyUser.display_name,
            email: spotifyUser.email,
            country: spotifyUser.country,
            product: spotifyUser.product,
            followers_count: spotifyUser.followers?.total || 0,
            spotify_profile_url: spotifyUser.external_urls?.spotify,
          },
          {
            onConflict: "spotify_user_id",
          }
        )
        .select()
        .single();

      if (error) throw error;

      // Store refresh token in database if provided
      if (refreshToken && expiresIn) {
        const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

        await supabase.from("refresh_tokens").upsert(
          {
            user_id: user.id,
            spotify_refresh_token: refreshToken,
            expires_at: expiresAt,
          },
          {
            onConflict: "user_id",
          }
        );
      }

      // Store the Spotify token in session storage
      sessionStorage.setItem("spotify_token", spotifyToken);
      sessionStorage.setItem("user_id", user.id);

      return { user, error: null };
    } catch (error) {
      console.error("Error signing in with Spotify:", error);
      return { user: null, error };
    }
  },

  // Get current user
  async getCurrentUser() {
    const userId = sessionStorage.getItem("user_id");
    if (!userId) return null;

    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("id", userId)
      .single();

    if (error) {
      console.error("Error getting current user:", error);
      return null;
    }

    return data;
  },

  // Get Spotify token
  getSpotifyToken() {
    return sessionStorage.getItem("spotify_token");
  },

  // Sign out
  async signOut() {
    sessionStorage.removeItem("spotify_token");
    sessionStorage.removeItem("user_id");
    // Note: We're not using Supabase auth, so no need to call supabase.auth.signOut()
  },

  // Check if user is authenticated
  isAuthenticated() {
    return !!(
      sessionStorage.getItem("spotify_token") &&
      sessionStorage.getItem("user_id")
    );
  },
};

// Database helper functions
export const db = {
  // Get user chats
  async getUserChats(userId: string) {
    const { data, error } = await supabase
      .from("chats")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    if (error) throw error;
    return data;
  },

  // Create new chat
  async createChat(userId: string, sessionId: string, title?: string) {
    const { data, error } = await supabase
      .from("chats")
      .insert({
        user_id: userId,
        session_id: sessionId,
        title: title || "New Chat",
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  // Get chat by session ID
  async getChatBySessionId(userId: string, sessionId: string) {
    const { data, error } = await supabase
      .from("chats")
      .select("*")
      .eq("user_id", userId)
      .eq("session_id", sessionId)
      .single();

    if (error && error.code !== "PGRST116") throw error;
    return data;
  },

  // Get chat messages
  async getChatMessages(chatId: string) {
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("chat_id", chatId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return data;
  },

  // Create message
  async createMessage(
    messageData: Database["public"]["Tables"]["messages"]["Insert"]
  ) {
    const { data, error } = await supabase
      .from("messages")
      .insert(messageData)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  // Save messages
  async saveMessages(
    messages: Database["public"]["Tables"]["messages"]["Insert"][]
  ) {
    const { data, error } = await supabase
      .from("messages")
      .insert(messages)
      .select();

    if (error) throw error;
    return data;
  },

  // Delete chat
  async deleteChat(chatId: string) {
    const { error } = await supabase.from("chats").delete().eq("id", chatId);

    if (error) throw error;
  },

  // Get user playlists
  async getUserPlaylists(userId: string) {
    const { data, error } = await supabase
      .from("playlists")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data;
  },

  // Save playlist
  async savePlaylist(
    playlist: Database["public"]["Tables"]["playlists"]["Insert"]
  ) {
    const { data, error } = await supabase
      .from("playlists")
      .insert(playlist)
      .select()
      .single();

    if (error) throw error;
    return data;
  },
};

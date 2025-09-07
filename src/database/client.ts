import { createClient } from "@supabase/supabase-js";
import { secrets } from "../config.js";

// Database types based on our schema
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
          apple_auth_token: string | null;
          apple_metadata: any;
          metadata: any;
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
          apple_auth_token?: string | null;
          apple_metadata?: any;
          metadata?: any;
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
          apple_auth_token?: string | null;
          apple_metadata?: any;
          metadata?: any;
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

// Initialize Supabase client
const supabaseUrl = secrets.SUPABASE_URL;
const supabaseKey = secrets.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Missing Supabase environment variables. Please set SUPABASE_URL and SUPABASE_ANON_KEY in your config file."
  );
}

export const supabase = createClient<any>(supabaseUrl, supabaseKey);

// Database service class for type-safe operations
export class DatabaseService {
  // User operations
  async createUser(userData: Database["public"]["Tables"]["users"]["Insert"]) {
    const { data, error } = await supabase
      .from("users")
      .upsert(userData, { onConflict: "spotify_user_id" })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getUserBySpotifyId(spotifyUserId: string) {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("spotify_user_id", spotifyUserId)
      .single();

    if (error && error.code !== "PGRST116") throw error;
    return data;
  }

  async updateUser(
    userId: string,
    updates: Database["public"]["Tables"]["users"]["Update"]
  ) {
    const { data, error } = await supabase
      .from("users")
      .update(updates)
      .eq("id", userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getUsersByIds(userIds: string[]) {
    const { data, error } = await supabase
      .from("users")
      .select(
        "id, display_name, email, country, product, followers_count, spotify_profile_url, apple_auth_token, apple_metadata, metadata"
      )
      .in("id", userIds);

    if (error) throw error;
    return data || [];
  }

  // Apple Music specific operations
  async updateUserAppleAuth(
    userId: string,
    appleAuthToken: string,
    appleMetadata: any
  ) {
    const { data, error } = await supabase
      .from("users")
      .update({
        apple_auth_token: appleAuthToken,
        apple_metadata: appleMetadata,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getUserAppleAuth(userId: string) {
    const { data, error } = await supabase
      .from("users")
      .select("apple_auth_token, apple_metadata")
      .eq("id", userId)
      .single();

    if (error && error.code !== "PGRST116") throw error;
    return data;
  }

  async clearUserAppleAuth(userId: string) {
    const { data, error } = await supabase
      .from("users")
      .update({
        apple_auth_token: null,
        apple_metadata: {},
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  // Refresh token operations
  async createRefreshToken(
    tokenData: Database["public"]["Tables"]["refresh_tokens"]["Insert"]
  ) {
    const { data, error } = await supabase
      .from("refresh_tokens")
      .upsert(tokenData, { onConflict: "user_id" })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getRefreshToken(userId: string) {
    const { data, error } = await supabase
      .from("refresh_tokens")
      .select("*")
      .eq("user_id", userId)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    if (error && error.code !== "PGRST116") throw error;
    return data;
  }

  async updateRefreshToken(
    tokenId: string,
    updates: Database["public"]["Tables"]["refresh_tokens"]["Update"]
  ) {
    const { data, error } = await supabase
      .from("refresh_tokens")
      .update(updates)
      .eq("id", tokenId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  // Chat operations
  async createChat(chatData: Database["public"]["Tables"]["chats"]["Insert"]) {
    const { data, error } = await supabase
      .from("chats")
      .insert(chatData)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getChatBySessionId(userId: string, sessionId: string) {
    const { data, error } = await supabase
      .from("chats")
      .select("*")
      .eq("user_id", userId)
      .eq("session_id", sessionId)
      .single();

    if (error && error.code !== "PGRST116") throw error;
    return data || null;
  }

  async getUserChats(userId: string) {
    const { data, error } = await supabase
      .from("chats")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    if (error) throw error;
    return data;
  }

  async getChatById(chatId: string) {
    const { data, error } = await supabase
      .from("chats")
      .select("*")
      .eq("id", chatId)
      .single();

    if (error && error.code !== "PGRST116") throw error;
    return data;
  }

  async updateChat(
    chatId: string,
    updates: Database["public"]["Tables"]["chats"]["Update"]
  ) {
    const { data, error } = await supabase
      .from("chats")
      .update(updates)
      .eq("id", chatId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async deleteChat(chatId: string) {
    const { error } = await supabase.from("chats").delete().eq("id", chatId);

    if (error) throw error;
  }

  // Message operations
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
  }

  async getChatMessages(chatId: string) {
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("chat_id", chatId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return data || [];
  }

  async createMessages(
    messagesData: Database["public"]["Tables"]["messages"]["Insert"][]
  ) {
    const { data, error } = await supabase
      .from("messages")
      .insert(messagesData)
      .select();

    if (error) throw error;
    return data;
  }

  // Playlist operations
  async createPlaylist(
    playlistData: Database["public"]["Tables"]["playlists"]["Insert"]
  ) {
    const { data, error } = await supabase
      .from("playlists")
      .insert(playlistData)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getUserPlaylists(userId: string) {
    const { data, error } = await supabase
      .from("playlists")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data;
  }

  async getPlaylistBySpotifyId(spotifyPlaylistId: string) {
    const { data, error } = await supabase
      .from("playlists")
      .select("*")
      .eq("spotify_playlist_id", spotifyPlaylistId)
      .single();

    if (error && error.code !== "PGRST116") throw error;
    return data;
  }

  async updatePlaylist(
    playlistId: string,
    updates: Database["public"]["Tables"]["playlists"]["Update"]
  ) {
    const { data, error } = await supabase
      .from("playlists")
      .update(updates)
      .eq("id", playlistId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async deletePlaylist(playlistId: string) {
    const { error } = await supabase
      .from("playlists")
      .delete()
      .eq("id", playlistId);

    if (error) throw error;
  }
}

// Export singleton instance
export const db = new DatabaseService();

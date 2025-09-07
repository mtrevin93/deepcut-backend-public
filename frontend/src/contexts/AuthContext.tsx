import React, { createContext, useContext, useEffect, useState } from "react";
import { User as SupabaseUser } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

// Types
interface User {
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
}

interface AuthContextType {
  user: User | null;
  supabaseUser: SupabaseUser | null;
  spotifyToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signInWithGoogle: () => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  linkSpotify: (
    spotifyUser: any,
    spotifyToken: string,
    refreshToken?: string,
    expiresIn?: number
  ) => Promise<void>;
  refreshUser: () => Promise<void>;
}

// Create context
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Auth provider component
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null);
  const [spotifyToken, setSpotifyToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize auth state
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        console.log("🔍 Initializing auth...");
        // Get initial session
        const {
          data: { session },
        } = await supabase.auth.getSession();

        console.log("🔍 Initial session:", session);

        if (session?.user) {
          console.log("🔍 User found, loading profile...");
          setSupabaseUser(session.user);
          await loadUserProfile(session.user.id);
        } else {
          console.log("🔍 No user session found");
          // Even if no user session, check for existing Spotify token
          const storedToken = sessionStorage.getItem("spotify_token");
          if (storedToken) {
            console.log("🔍 Found stored Spotify token but no user session");
            setSpotifyToken(storedToken);
          }
        }
      } catch (error) {
        console.error("❌ Error initializing auth:", error);
      } finally {
        console.log("🔍 Auth initialization complete");
        setIsLoading(false);
      }
    };

    initializeAuth();

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      console.log("🔍 Auth state changed:", _event, session?.user?.id);
      try {
        if (session?.user) {
          setSupabaseUser(session.user);
          await loadUserProfile(session.user.id);
        } else {
          setSupabaseUser(null);
          setUser(null);
          setSpotifyToken(null);
        }
      } catch (error) {
        console.error("❌ Error in auth state change:", error);
      } finally {
        setIsLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Load user profile from database
  const loadUserProfile = async (userId: string) => {
    console.log("🔍 Loading user profile for:", userId);

    try {
      // TEMPORARY: Skip all database calls and create minimal user to get app working
      console.log(
        "⚠️ Bypassing all database calls - creating minimal user profile"
      );

      setUser({
        id: userId,
        spotify_user_id: null,
        display_name: "User",
        email: null,
        country: null,
        product: null,
        followers_count: 0,
        spotify_profile_url: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      console.log("✅ Minimal user profile created - app should load now");

      // Load Spotify token if available
      const storedToken = sessionStorage.getItem("spotify_token");
      if (storedToken) {
        setSpotifyToken(storedToken);
        console.log("🔍 Loaded stored Spotify token");

        // If we have a Spotify token, we should also set a minimal spotify_user_id
        // so the UI shows as connected
        setUser((prevUser) =>
          prevUser
            ? {
                ...prevUser,
                spotify_user_id: "connected", // Minimal indicator that Spotify is connected
                display_name: prevUser.display_name || "Spotify User",
              }
            : null
        );
        console.log("🔍 Updated user profile to show Spotify connection");
      }

      console.log("✅ loadUserProfile completed successfully");
    } catch (error) {
      console.error("❌ Error in loadUserProfile:", error);
      throw error;
    }
  };

  // Sign up with email and password
  const signUpWithEmail = async (email: string, password: string) => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}`,
        },
      });

      if (error) throw error;

      // Create user profile if user was created
      if (data.user) {
        const { error: insertError } = await supabase.from("users").insert({
          id: data.user.id,
          email: data.user.email,
        });
        if (insertError) {
          console.error("Error creating user profile:", insertError);
        }
      }
    } catch (error) {
      console.error("Error signing up with email:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // Sign in with email and password
  const signInWithEmail = async (email: string, password: string) => {
    try {
      setIsLoading(true);
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;
    } catch (error) {
      console.error("Error signing in with email:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // Sign in with Google
  const signInWithGoogle = async () => {
    try {
      setIsLoading(true);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}`,
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });

      if (error) throw error;
    } catch (error) {
      console.error("Error signing in with Google:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // Sign out function
  const signOut = async () => {
    try {
      setIsLoading(true);
      await supabase.auth.signOut();
      sessionStorage.removeItem("spotify_token");
      setUser(null);
      setSupabaseUser(null);
      setSpotifyToken(null);
    } catch (error) {
      console.error("Error signing out:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Link Spotify account to current user
  const linkSpotify = async (
    spotifyUser: any,
    spotifyToken: string,
    refreshToken?: string,
    expiresIn?: number
  ) => {
    console.log("🔗 linkSpotify called with:", {
      hasSpotifyUser: !!spotifyUser,
      hasSpotifyToken: !!spotifyToken,
      hasRefreshToken: !!refreshToken,
      refreshTokenLength: refreshToken?.length,
      expiresIn,
    });

    if (!supabaseUser) {
      throw new Error("No authenticated user");
    }

    try {
      setIsLoading(true);

      console.log(
        "⚠️ Skipping user profile update - database operations bypassed"
      );
      // TEMPORARY: Skip user profile update until database is properly set up
      // const { error: userError } = await supabase
      //   .from("users")
      //   .update({
      //     spotify_user_id: spotifyUser.id,
      //     display_name: spotifyUser.display_name,
      //     country: spotifyUser.country,
      //     product: spotifyUser.product,
      //     followers_count: spotifyUser.followers?.total || 0,
      //     spotify_profile_url: spotifyUser.external_urls?.spotify,
      //   })
      //   .eq("id", supabaseUser.id);
      //
      // if (userError) throw userError;

      // Store refresh token if provided
      if (refreshToken && expiresIn) {
        console.log("💾 Saving refresh token to database...");
        console.log("🔍 Refresh token details:", {
          hasRefreshToken: !!refreshToken,
          refreshTokenLength: refreshToken?.length,
          expiresIn,
          userId: supabaseUser.id,
        });
        const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

        try {
          const { error: tokenError } = await supabase
            .from("refresh_tokens")
            .upsert(
              {
                user_id: supabaseUser.id,
                spotify_refresh_token: refreshToken,
                expires_at: expiresAt,
              },
              {
                onConflict: "user_id",
              }
            );
          if (tokenError) {
            console.error("❌ Error saving refresh token:", tokenError);
            console.error("❌ Full error details:", {
              code: tokenError.code,
              message: tokenError.message,
              details: tokenError.details,
              hint: tokenError.hint,
            });
          } else {
            console.log("✅ Refresh token saved successfully");
          }
        } catch (error) {
          console.error("❌ Failed to save refresh token:", error);
        }
      }

      // Store the Spotify token in session storage
      sessionStorage.setItem("spotify_token", spotifyToken);
      setSpotifyToken(spotifyToken);

      // Update local user state with Spotify data
      setUser((prevUser) =>
        prevUser
          ? {
              ...prevUser,
              spotify_user_id: spotifyUser.id,
              display_name: spotifyUser.display_name || prevUser.display_name,
              country: spotifyUser.country || prevUser.country,
              product: spotifyUser.product || prevUser.product,
              followers_count:
                spotifyUser.followers?.total || prevUser.followers_count,
              spotify_profile_url:
                spotifyUser.external_urls?.spotify ||
                prevUser.spotify_profile_url,
              updated_at: new Date().toISOString(),
            }
          : null
      );

      console.log(
        "✅ Spotify account linked successfully (local state updated)"
      );
    } catch (error) {
      console.error("Error linking Spotify:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // Refresh user data
  const refreshUser = async () => {
    if (supabaseUser) {
      await loadUserProfile(supabaseUser.id);
    }
  };

  const value: AuthContextType = {
    user,
    supabaseUser,
    spotifyToken,
    isLoading,
    isAuthenticated: !!supabaseUser,
    signInWithGoogle,
    signUpWithEmail,
    signInWithEmail,
    signOut,
    linkSpotify,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Custom hook to use auth context
export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

// Custom hook for database operations
export function useDatabase() {
  const { supabaseUser } = useAuth();

  return {
    // Chat operations
    async getUserChats() {
      if (!supabaseUser) throw new Error("User not authenticated");
      return supabase
        .from("chats")
        .select("*")
        .eq("user_id", supabaseUser.id)
        .order("updated_at", { ascending: false });
    },

    async createChat(sessionId: string, title?: string) {
      if (!supabaseUser) throw new Error("User not authenticated");
      return supabase
        .from("chats")
        .insert({
          user_id: supabaseUser.id,
          session_id: sessionId,
          title: title || "New Chat",
        })
        .select()
        .single();
    },

    async getChatBySessionId(sessionId: string) {
      if (!supabaseUser) throw new Error("User not authenticated");
      return supabase
        .from("chats")
        .select("*")
        .eq("user_id", supabaseUser.id)
        .eq("session_id", sessionId)
        .single();
    },

    async getChatMessages(chatId: string) {
      return supabase
        .from("messages")
        .select("*")
        .eq("chat_id", chatId)
        .order("created_at", { ascending: true });
    },

    async createMessage(messageData: any) {
      return supabase.from("messages").insert(messageData).select().single();
    },

    async saveMessages(messages: any[]) {
      return supabase.from("messages").insert(messages).select();
    },

    async deleteChat(chatId: string) {
      return supabase.from("chats").delete().eq("id", chatId);
    },

    // Playlist operations
    async getUserPlaylists() {
      if (!supabaseUser) throw new Error("User not authenticated");
      return supabase
        .from("playlists")
        .select("*")
        .eq("user_id", supabaseUser.id)
        .order("created_at", { ascending: false });
    },

    async savePlaylist(playlist: any) {
      if (!supabaseUser) throw new Error("User not authenticated");
      return supabase
        .from("playlists")
        .insert({ ...playlist, user_id: supabaseUser.id })
        .select()
        .single();
    },
  };
}

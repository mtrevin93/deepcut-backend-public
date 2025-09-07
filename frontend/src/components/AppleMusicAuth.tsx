import React, { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";

interface AppleMusicStats {
  apple_music_tracks: number;
  apple_music_playlists: number;
  apple_music_genres: number;
  blended_genres: number;
  blended_tracks: number;
  has_spotify_data: boolean;
  common_genres: number;
  common_artists: number;
}

export const AppleMusicAuth: React.FC = () => {
  const { user } = useAuth();
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<AppleMusicStats | null>(null);
  const [appleMusicStatus, setAppleMusicStatus] = useState<
    "loading" | "configured" | "not_configured"
  >("loading");

  useEffect(() => {
    checkAppleMusicStatus();
    if (user) {
      checkUserAppleMusicData();
    }
  }, [user]);

  const checkAppleMusicStatus = async () => {
    try {
      const response = await fetch("/api/apple-music/status");
      const data = await response.json();

      if (data.status === "configured") {
        setAppleMusicStatus("configured");
      } else {
        setAppleMusicStatus("not_configured");
      }
    } catch (error) {
      console.error("Error checking Apple Music status:", error);
      setAppleMusicStatus("not_configured");
    }
  };

  const checkUserAppleMusicData = async () => {
    if (!user) return;

    try {
      const response = await fetch(`/api/apple-music/user-data/${user.id}`);
      const data = await response.json();

      if (data.hasAppleMusic) {
        setIsConnected(true);
        setStats({
          apple_music_tracks: data.stats.total_tracks,
          apple_music_playlists: data.stats.total_playlists,
          apple_music_genres: data.stats.favorite_genres,
          blended_genres: 0, // Will be populated after sync
          blended_tracks: 0, // Will be populated after sync
          has_spotify_data: false, // Will be determined by backend
          common_genres: 0,
          common_artists: 0,
        });
        console.log("🍎 User already has Apple Music data:", data);
      }
    } catch (error) {
      console.log("🍎 User does not have Apple Music data yet");
    }
  };

  const connectAppleMusic = async () => {
    if (!user) {
      console.error("❌ No user found");
      setError("Please sign in first");
      return;
    }

    setIsConnecting(true);
    setError(null);

    try {
      if (appleMusicStatus !== "configured") {
        console.error("❌ Apple Music not configured:", appleMusicStatus);
        setError("Apple Music API is not configured on the server");
        return;
      }

      // Check if MusicKit is available
      if (!window.MusicKit) {
        console.error("❌ MusicKit not loaded");
        setError("Apple Music API not loaded. Please refresh the page.");
        return;
      }

      // Get MusicKit instance
      const music = window.MusicKit.getInstance();

      if (!music) {
        console.error("❌ MusicKit not initialized");
        setError(
          "Apple Music not initialized. Please check your configuration."
        );
        return;
      }

      // Check current authorization status first
      let authStatus = music.authorizationStatus;

      // Authorization status values: 0=notDetermined, 1=denied, 2=restricted, 3=authorized
      const AUTHORIZED_STATUS = 3;

      // If not authorized, request authorization
      if (authStatus !== AUTHORIZED_STATUS && !music.isAuthorized) {
        try {
          await music.authorize();
          authStatus = music.authorizationStatus;
        } catch (authError) {
          console.error("❌ Authorization error:", authError);
          setError("Apple Music authorization was denied or failed");
          return;
        }
      }

      // Check final authorization status
      if (authStatus !== AUTHORIZED_STATUS && !music.isAuthorized) {
        console.error("❌ Final authorization status:", authStatus);
        setError("Apple Music authorization was not granted");
        return;
      }

      // Apple Music authorized successfully

      // Sync user data with backend
      const syncResponse = await fetch("/api/apple-music/sync-user-data", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Music-User-Token": music.musicUserToken,
        },
        body: JSON.stringify({
          userId: user.id,
        }),
      });

      if (!syncResponse.ok) {
        const errorData = await syncResponse.json();
        throw new Error(errorData.message || "Failed to sync Apple Music data");
      }

      const syncData = await syncResponse.json();

      setIsConnected(true);
      setStats(syncData.stats);
    } catch (error: any) {
      console.error("Apple Music connection error:", error);
      setError(error.message || "Failed to connect to Apple Music");
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnectAppleMusic = async () => {
    try {
      // Disconnect from backend first
      if (user) {
        const response = await fetch(`/api/apple-music/disconnect/${user.id}`, {
          method: "DELETE",
        });

        if (response.ok) {
          // Apple Music data cleared from backend
        }
      }

      // Then disconnect from MusicKit
      if (window.MusicKit) {
        const music = window.MusicKit.getInstance();
        if (music) {
          await music.unauthorize();
        }
      }

      setIsConnected(false);
      setStats(null);
      // Apple Music disconnected
    } catch (error) {
      console.error("Error disconnecting Apple Music:", error);
    }
  };

  // Show loading state
  if (appleMusicStatus === "loading") {
    return (
      <div className="inline-flex items-center px-4 py-2 text-sm text-gray-400">
        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-400 mr-2"></div>
        Loading Apple Music...
      </div>
    );
  }

  // Show not configured state
  if (appleMusicStatus === "not_configured") {
    return (
      <div className="inline-flex items-center px-4 py-2 text-sm text-red-400">
        <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
        </svg>
        Apple Music Not Available
      </div>
    );
  }

  // Render compact button like Spotify
  return !isConnected ? (
    <div className="flex flex-col items-end">
      <button
        onClick={connectAppleMusic}
        disabled={isConnecting || !user}
        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-lg text-white bg-gray-800 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-black focus:ring-gray-500 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
        title={
          !user
            ? "Please sign in first"
            : isConnecting
            ? "Connecting..."
            : "Connect to Apple Music"
        }
      >
        <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 24 24">
          <path d="M23.994 6.124c0-.738-.065-1.47-.24-2.184-.317-1.31-1.062-2.31-2.18-3.043C21.003.517 20.373.285 19.7.164c-.517-.093-1.038-.135-1.564-.15-.04-.001-.08-.004-.12-.004H5.986c-.04 0-.08.003-.12.004-.525.015-1.046.057-1.563.15-.674.121-1.304.353-1.875.733-1.118.733-1.863 1.732-2.18 3.043-.175.714-.24 1.446-.24 2.184v11.751c0 .738.065 1.47.24 2.184.317 1.31 1.062 2.31 2.18 3.043.571.38 1.201.612 1.875.733.517.093 1.038.135 1.563.15.04.001.08.004.12.004h12.028c.04 0 .08-.003.12-.004.526-.015 1.047-.057 1.564-.15.673-.121 1.303-.353 1.874-.733 1.118-.733 1.863-1.732 2.18-3.043.175-.714.24-1.446.24-2.184V6.124zM12.15 19.738c-4.2 0-7.597-3.397-7.597-7.597s3.397-7.597 7.597-7.597 7.597 3.397 7.597 7.597-3.397 7.597-7.597 7.597zm0-13.294c-3.142 0-5.697 2.555-5.697 5.697s2.555 5.697 5.697 5.697 5.697-2.555 5.697-5.697-2.555-5.697-5.697-5.697z" />
        </svg>
        {isConnecting ? "Connecting..." : "Connect Apple Music"}
      </button>
      {error && (
        <div className="mt-2 text-xs text-red-400 max-w-xs text-right">
          {error}
        </div>
      )}
    </div>
  ) : (
    <div className="flex items-center space-x-2">
      <button
        onClick={disconnectAppleMusic}
        className="flex items-center space-x-2 text-white hover:text-gray-300 transition-colors cursor-pointer"
      >
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M23.994 6.124c0-.738-.065-1.47-.24-2.184-.317-1.31-1.062-2.31-2.18-3.043C21.003.517 20.373.285 19.7.164c-.517-.093-1.038-.135-1.564-.15-.04-.001-.08-.004-.12-.004H5.986c-.04 0-.08.003-.12.004-.525.015-1.046.057-1.563.15-.674.121-1.304.353-1.875.733-1.118.733-1.863 1.732-2.18 3.043-.175.714-.24 1.446-.24 2.184v11.751c0 .738.065 1.47.24 2.184.317 1.31 1.062 2.31 2.18 3.043.571.38 1.201.612 1.875.733.517.093 1.038.135 1.563.15.04.001.08.004.12.004h12.028c.04 0 .08-.003.12-.004.526-.015 1.047-.057 1.564-.15.673-.121 1.303-.353 1.874-.733 1.118-.733 1.863-1.732 2.18-3.043.175-.714.24-1.446.24-2.184V6.124zM12.15 19.738c-4.2 0-7.597-3.397-7.597-7.597s3.397-7.597 7.597-7.597 7.597 3.397 7.597 7.597-3.397 7.597-7.597 7.597zm0-13.294c-3.142 0-5.697 2.555-5.697 5.697s2.555 5.697 5.697 5.697 5.697-2.555 5.697-5.697-2.555-5.697-5.697-5.697z" />
        </svg>
        <span className="text-sm">Apple Music</span>
      </button>
    </div>
  );
};

// Extend the Window interface to include MusicKit
declare global {
  interface Window {
    MusicKit: any;
  }
}

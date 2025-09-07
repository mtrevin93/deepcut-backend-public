import React, { useEffect, useState, useRef } from "react";
import { useAuth } from "../contexts/AuthContext";

const SpotifyAuth: React.FC = () => {
  const {
    user,
    spotifyToken,
    linkSpotify,
    signOut,
    isLoading,
    isAuthenticated,
    setUser,
    setSpotifyToken,
  } = useAuth();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    handleSpotifyCallback();
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const authenticateSpotify = async () => {
    try {
      // Clear any previous callback processing flag
      sessionStorage.removeItem("spotify_callback_processed");

      const response = await fetch("/auth/spotify/client-id");
      const data = await response.json();

      const scopes = [
        "user-read-private",
        "user-read-email",
        "playlist-read-private",
        "playlist-read-collaborative",
        "playlist-modify-public",
        "playlist-modify-private",
        "ugc-image-upload",
        "user-library-read",
        "user-top-read",
        "user-read-playback-state",
        "user-modify-playback-state",
        "user-read-currently-playing",
      ].join(" ");

      // Use dynamic redirect URI based on environment
      const redirectUri = window.location.origin;
      const state = Math.random().toString(36).substring(2, 15);

      const codeVerifier = generateCodeVerifier();
      const codeChallenge = await generateCodeChallenge(codeVerifier);

      localStorage.setItem("spotify_code_verifier", codeVerifier);

      const authUrl =
        `https://accounts.spotify.com/authorize?` +
        `response_type=code&` +
        `client_id=${data.clientId}&` +
        `scope=${encodeURIComponent(scopes)}&` +
        `redirect_uri=${encodeURIComponent(redirectUri)}&` +
        `state=${state}&` +
        `code_challenge_method=S256&` +
        `code_challenge=${codeChallenge}`;

      // Open in popup window
      const popup = window.open(
        authUrl,
        "spotify-auth",
        "width=500,height=600,scrollbars=yes,resizable=yes"
      );

      if (!popup) {
        throw new Error(
          "Popup was blocked. Please allow popups for this site and try again."
        );
      }

      // Listen for popup to close or send message
      const checkClosed = setInterval(() => {
        if (popup.closed) {
          clearInterval(checkClosed);
          // Check for stored token after popup closes
          setTimeout(() => {
            checkForStoredToken();
          }, 500);
        }
      }, 1000);

      // Listen for messages from popup
      const messageListener = async (event: MessageEvent) => {
        if (event.origin !== window.location.origin) {
          return;
        }

        if (event.data.type === "spotify-auth-success") {
          // Register user with comprehensive Spotify data
          await registerWithSpotify(
            event.data.token,
            event.data.refreshToken,
            event.data.expiresIn
          );
          popup.close();
          clearInterval(checkClosed);
          window.removeEventListener("message", messageListener);
        } else if (event.data.type === "spotify-auth-error") {
          console.error("Spotify auth error:", event.data.error);
          popup.close();
          clearInterval(checkClosed);
          window.removeEventListener("message", messageListener);
        }
      };

      window.addEventListener("message", messageListener);
    } catch (error) {
      console.error("Spotify auth error:", error);
    }
  };

  const checkForStoredToken = async () => {
    const storedAccessToken = localStorage.getItem("spotify_access_token");
    const storedRefreshToken = localStorage.getItem("spotify_refresh_token");

    if (storedAccessToken && storedRefreshToken) {
      await registerWithSpotify(storedAccessToken, storedRefreshToken, 3600); // Default 1 hour
      localStorage.removeItem("spotify_access_token");
      localStorage.removeItem("spotify_refresh_token");
    }
  };

  const handleSpotifyCallback = async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const authCode = urlParams.get("code");
    const error = urlParams.get("error");

    // Prevent multiple processing of the same callback
    if (sessionStorage.getItem("spotify_callback_processed")) {
      return;
    }
    sessionStorage.setItem("spotify_callback_processed", "true");

    if (authCode) {
      try {
        const tokenData = await exchangeCodeForToken(authCode);

        // Check if we're in a popup window
        if (window.opener && window.opener !== window) {
          // We're in a popup - send token to parent and close
          try {
            window.opener.postMessage(
              {
                type: "spotify-auth-success",
                token: tokenData.access_token,
                refreshToken: tokenData.refresh_token,
                expiresIn: tokenData.expires_in,
              },
              window.location.origin
            );
            window.close();
          } catch (error) {
            // Fallback: store in localStorage for parent to pick up
            localStorage.setItem(
              "spotify_access_token",
              tokenData.access_token
            );
            localStorage.setItem(
              "spotify_refresh_token",
              tokenData.refresh_token
            );
            window.close();
          }
        } else {
          // We're in the main window
          await registerWithSpotify(
            tokenData.access_token,
            tokenData.refresh_token,
            tokenData.expires_in
          );
          window.history.replaceState(null, "", window.location.pathname);
        }
      } catch (error) {
        console.error("Token exchange failed:", error);
        if (window.opener && window.opener !== window) {
          try {
            window.opener.postMessage(
              {
                type: "spotify-auth-error",
                error:
                  error instanceof Error
                    ? error.message
                    : "Token exchange failed",
              },
              window.location.origin
            );
            window.close();
          } catch (e) {
            window.close();
          }
        }
      }
    } else if (error) {
      if (window.opener && window.opener !== window) {
        try {
          window.opener.postMessage(
            {
              type: "spotify-auth-error",
              error: error,
            },
            window.location.origin
          );
          window.close();
        } catch (e) {
          window.close();
        }
      }
    }
  };

  const registerWithSpotify = async (
    accessToken: string,
    refreshToken: string,
    expiresIn: number
  ) => {
    if (!user?.id) {
      throw new Error("No authenticated user");
    }

    try {
      console.log("🔄 Registering user with comprehensive Spotify data...");

      const response = await fetch("/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: user.id,
          refresh_token: refreshToken,
          expires_in: expiresIn,
          access_token: accessToken,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Registration failed");
      }

      const result = await response.json();
      console.log("✅ User registered successfully:", result);

      // Store the Spotify token in session storage
      sessionStorage.setItem("spotify_token", accessToken);
      setSpotifyToken(accessToken);

      // Get fresh user profile to update the UI
      const userProfile = await getUserProfile(accessToken);

      // Update local user state with Spotify data
      setUser((prevUser) =>
        prevUser
          ? {
              ...prevUser,
              spotify_user_id: userProfile.id,
              display_name: userProfile.display_name || prevUser.display_name,
              email: userProfile.email || prevUser.email,
              country: userProfile.country || prevUser.country,
              product: userProfile.product || prevUser.product,
              followers_count:
                userProfile.followers?.total || prevUser.followers_count,
              spotify_profile_url:
                userProfile.external_urls?.spotify ||
                prevUser.spotify_profile_url,
            }
          : prevUser
      );

      console.log("✅ Spotify registration complete with comprehensive data");

      if (result.metadata_stats) {
        console.log("📊 Spotify data collected:", result.metadata_stats);
      }
    } catch (error) {
      console.error("❌ Registration failed:", error);
      throw error;
    }
  };

  const exchangeCodeForToken = async (authCode: string) => {
    const codeVerifier = localStorage.getItem("spotify_code_verifier");
    if (!codeVerifier) throw new Error("Code verifier not found");

    const response = await fetch("/auth/spotify/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: authCode,
        codeVerifier: codeVerifier,
        redirectUri: window.location.origin,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      if (errorData.code === "INVALID_GRANT") {
        // Clear any stored tokens and force re-authentication
        localStorage.removeItem("spotify_code_verifier");
        localStorage.removeItem("spotify_access_token");
        localStorage.removeItem("spotify_refresh_token");
        sessionStorage.removeItem("spotify_callback_processed");
        throw new Error(
          "Authorization code expired. Please try connecting to Spotify again."
        );
      }
      throw new Error(
        errorData.details || errorData.error || "Token exchange failed"
      );
    }

    const data = await response.json();
    localStorage.removeItem("spotify_code_verifier");
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_in: data.expires_in,
    };
  };

  const getUserProfile = async (token: string) => {
    const response = await fetch("https://api.spotify.com/v1/me", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch user profile");
    }

    return response.json();
  };

  const generateCodeVerifier = () => {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return btoa(String.fromCharCode.apply(null, Array.from(array)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=/g, "");
  };

  const generateCodeChallenge = async (codeVerifier: string) => {
    const encoder = new TextEncoder();
    const data = encoder.encode(codeVerifier);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return btoa(
      String.fromCharCode.apply(null, Array.from(new Uint8Array(digest)))
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=/g, "");
  };

  const reconnectSpotify = async () => {
    // Clear existing tokens
    sessionStorage.removeItem("spotify_token");
    localStorage.removeItem("spotify_access_token");
    localStorage.removeItem("spotify_refresh_token");

    // Close dropdown
    setDropdownOpen(false);

    // Start new authentication flow
    await authenticateSpotify();
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {isLoading ? (
        <div className="flex items-center space-x-2 text-gray-400">
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-400"></div>
          <span className="text-sm">Loading...</span>
        </div>
      ) : !isAuthenticated ? (
        <div className="text-sm text-gray-400">
          Please sign in to connect Spotify
        </div>
      ) : spotifyToken && user?.spotify_user_id ? (
        <div className="flex items-center space-x-2">
          {/* Connected State with Dropdown */}
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center space-x-2 text-white hover:text-gray-300 transition-colors cursor-pointer"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                clipRule="evenodd"
              />
            </svg>
            <span className="text-sm font-medium">
              {user.display_name || "Spotify Connected"}
            </span>
            <svg
              className={`w-4 h-4 transition-transform duration-200 ${
                dropdownOpen ? "rotate-180" : ""
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>

          {/* Dropdown Menu */}
          {dropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-48 bg-gray-800 rounded-lg shadow-lg border border-gray-700 z-50">
              <div className="py-1">
                <button
                  onClick={reconnectSpotify}
                  className="flex items-center w-full px-4 py-2 text-sm text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
                >
                  <svg
                    className="w-4 h-4 mr-3"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  Reconnect Spotify
                </button>
                <div className="border-t border-gray-700"></div>
                <button
                  onClick={() => {
                    setDropdownOpen(false);
                    signOut();
                  }}
                  className="flex items-center w-full px-4 py-2 text-sm text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
                >
                  <svg
                    className="w-4 h-4 mr-3"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                    />
                  </svg>
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <button
          onClick={authenticateSpotify}
          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-lg text-white bg-gray-800 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-black focus:ring-gray-500 transition-colors duration-200"
        >
          <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.42 1.56-.299.421-1.02.599-1.559.3z" />
          </svg>
          Connect Spotify
        </button>
      )}
    </div>
  );
};

export default SpotifyAuth;

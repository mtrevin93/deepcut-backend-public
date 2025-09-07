import React, { useState, useEffect } from "react";

interface User {
  id: string;
  display_name: string | null;
  email: string | null;
  country: string | null;
}

interface TestResult {
  success: boolean;
  result?: any;
  error?: string;
}

const UserPlaylistTester: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [ownerId, setOwnerId] = useState<string>("");
  const [prompt, setPrompt] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(true);
  const [result, setResult] = useState<TestResult | null>(null);

  // Fetch users from the database
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const response = await fetch("/playlist/users", {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const data = await response.json();
          console.log("✅ Fetched users:", data);
          setUsers(data.users || []);
        } else {
          const errorData = await response.json().catch(() => ({}));
          console.error("Failed to fetch users:", response.status, errorData);
        }
      } catch (error) {
        console.error("Error fetching users:", error);
      } finally {
        setLoadingUsers(false);
      }
    };

    fetchUsers();
  }, []);

  const handleUserToggle = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const testUserPlaylistGeneration = async () => {
    if (selectedUserIds.length === 0) {
      setResult({
        success: false,
        error: "Please select at least one user",
      });
      return;
    }

    if (!ownerId) {
      setResult({
        success: false,
        error: "Please select a playlist owner",
      });
      return;
    }

    if (!prompt.trim()) {
      setResult({
        success: false,
        error: "Please enter a prompt",
      });
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const requestBody = {
        userIds: selectedUserIds,
        ownerId: ownerId,
        context: prompt.trim(),
        songCount: 15,
        includeReasons: true,
        focusOnDeepCuts: true,
        createSpotifyPlaylist: true, // Enable Spotify playlist creation
      };

      const response = await fetch("/playlist/generate-from-users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();

      if (response.ok) {
        setResult({
          success: true,
          result: data.result,
        });
      } else {
        setResult({
          success: false,
          error: data.error || "Unknown error occurred",
        });
      }
    } catch (error) {
      console.error("Test error:", error);
      setResult({
        success: false,
        error: error instanceof Error ? error.message : "Network error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-gray-800/50 rounded-lg border border-gray-700 p-6">
        <h3 className="text-xl font-semibold text-white mb-4">
          User Playlist Generator
        </h3>

        {/* User Selection */}
        <div className="mb-6">
          <h4 className="text-sm font-medium text-gray-300 mb-3">
            Select Users ({selectedUserIds.length} selected):
          </h4>

          {loadingUsers ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
              <span className="ml-2 text-gray-400">Loading users...</span>
            </div>
          ) : users.length === 0 ? (
            <div className="bg-yellow-900/50 border border-yellow-600 rounded-lg p-3">
              <p className="text-yellow-200 text-sm">
                No users found in database. Make sure users are registered.
              </p>
            </div>
          ) : (
            <div className="max-h-60 overflow-y-auto bg-gray-700/30 rounded-lg p-3">
              <div className="space-y-2">
                {users.map((user) => (
                  <label
                    key={user.id}
                    className="flex items-center space-x-3 p-2 hover:bg-gray-600/30 rounded cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedUserIds.includes(user.id)}
                      onChange={() => handleUserToggle(user.id)}
                      className="rounded border-gray-600 bg-gray-700 text-blue-600 focus:ring-blue-500"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-medium truncate">
                        {user.display_name || "Anonymous User"}
                      </p>
                      <p className="text-gray-400 text-sm truncate">
                        {user.email || user.id}
                        {user.country && ` • ${user.country}`}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Playlist Owner Selection */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Playlist Owner:
          </label>
          <select
            value={ownerId}
            onChange={(e) => setOwnerId(e.target.value)}
            className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Select who will own the playlist...</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.display_name || "Anonymous User"} ({user.email || user.id}
                )
              </option>
            ))}
          </select>
        </div>

        {/* Prompt Input */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Prompt:
          </label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., Create a playlist for a road trip with friends..."
            rows={3}
            className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>

        {/* Generate Button */}
        <button
          onClick={testUserPlaylistGeneration}
          disabled={
            loading ||
            selectedUserIds.length === 0 ||
            !ownerId ||
            !prompt.trim()
          }
          className="w-full px-4 py-3 font-medium text-white bg-green-600 hover:bg-green-500 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-green-500"
        >
          {loading ? "Generating Playlist..." : "Generate Playlist"}
        </button>
      </div>

      {/* Results Display */}
      {result && (
        <div className="bg-gray-800/50 rounded-lg border border-gray-700 p-6">
          {result.success ? (
            <div className="space-y-4">
              <div className="bg-green-900/50 border border-green-600 rounded-lg p-4">
                <p className="text-green-200 font-medium">
                  ✅ {result.result.message || `Playlist: ${result.result.playlistName || result.result.playlistGeneration?.playlistName}`}
                </p>
                <p className="text-green-300 text-sm mt-1">
                  {result.result.totalSongs || result.result.songs?.length || 0} songs generated
                </p>
                
                {/* Display playlist links for each platform */}
                {result.result.playlists && result.result.playlists.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {result.result.playlists.map((playlist: any, index: number) => (
                      <div key={index}>
                        {playlist.platform === 'spotify' && (
                          <a
                            href={playlist.spotify_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center text-green-400 hover:text-green-300 text-sm font-medium mr-4"
                          >
                            🎵 Open in Spotify
                            <svg
                              className="w-3 h-3 ml-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                              />
                            </svg>
                          </a>
                        )}
                        {playlist.platform === 'apple_music' && (
                          <a
                            href={playlist.apple_music_url || `https://music.apple.com/library/playlist/${playlist.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center text-red-400 hover:text-red-300 text-sm font-medium"
                          >
                            🍎 Open in Apple Music
                            <svg
                              className="w-3 h-3 ml-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                              />
                            </svg>
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Fallback for old response format */}
                {result.result.spotifyPlaylist && !result.result.playlists && (
                  <div className="mt-2">
                    <a
                      href={
                        result.result.spotifyPlaylist.external_urls?.spotify
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-green-400 hover:text-green-300 text-sm font-medium"
                    >
                      🎵 Open in Spotify
                      <svg
                        className="w-3 h-3 ml-1"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                        />
                      </svg>
                    </a>
                  </div>
                )}
              </div>

              {result.result.songs && result.result.songs.length > 0 && (
                <div className="bg-gray-700/50 rounded-lg p-4">
                  <h5 className="font-medium text-white mb-3">Songs:</h5>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {result.result.songs.map((song: any, index: number) => (
                      <div key={index} className="text-sm">
                        <p className="text-white font-medium">{song.title}</p>
                        <p className="text-gray-400">by {song.artist}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-red-900/50 border border-red-600 rounded-lg p-4">
              <p className="text-red-200 font-medium">❌ Error:</p>
              <p className="text-red-300 mt-1">{result.error}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default UserPlaylistTester;

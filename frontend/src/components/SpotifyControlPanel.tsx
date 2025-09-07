import React, { useState } from "react";
import { useAuth } from "../contexts/AuthContext";

const SpotifyControlPanel: React.FC = () => {
  const { spotifyToken } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any>(null);
  const [searchType, setSearchType] = useState<
    "tracks" | "albums" | "playlists" | "episodes"
  >("tracks");

  const sendCommand = async (command: string) => {
    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: command,
          sessionId: "control-panel",
          spotifyToken: spotifyToken,
        }),
      });

      if (response.ok) {
        console.log("Command sent successfully:", command);
      }
    } catch (error) {
      console.error("Failed to send command:", error);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `search for ${searchType} "${searchQuery}"`,
          sessionId: "search",
          spotifyToken: spotifyToken,
        }),
      });

      if (!response.ok) return;

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) return;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === "tool_results") {
                const searchResult = data.data.find((result: any) =>
                  result.toolName?.includes("search")
                );

                if (searchResult?.result) {
                  setSearchResults(searchResult.result);
                }
              }
            } catch (e) {
              console.error("Error parsing search results:", e);
            }
          }
        }
      }
    } catch (error) {
      console.error("Failed to search:", error);
    }
  };

  const createPlaylist = (trackUri: string) => {
    sendCommand(`create a playlist with track ${trackUri}`);
  };

  const addToPlaylist = (trackUri: string) => {
    sendCommand(`add ${trackUri} to my playlist`);
  };

  const renderSearchResults = () => {
    if (!searchResults) return null;

    const results =
      searchResults.tracks ||
      searchResults.albums ||
      searchResults.playlists ||
      searchResults.episodes;
    const type = searchResults.tracks
      ? "tracks"
      : searchResults.albums
      ? "albums"
      : searchResults.playlists
      ? "playlists"
      : "episodes";

    return (
      <div className="mt-6 p-4 bg-gray-700/50 rounded-lg border border-gray-600">
        <h4 className="text-lg font-semibold text-white mb-4">
          Search Results ({type})
        </h4>
        {results && results.length > 0 ? (
          <div className="space-y-3">
            {results.slice(0, 5).map((item: any, index: number) => (
              <div
                key={index}
                className="p-4 bg-gray-800/50 rounded-lg border border-gray-600 hover:border-gray-500 transition-colors duration-200"
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <h5 className="font-semibold text-white text-sm">
                      {item.name}
                    </h5>
                    <p className="text-gray-300 text-xs mt-1">
                      {item.artist || item.show || item.owner}
                    </p>
                    {item.album && (
                      <p className="text-gray-400 text-xs mt-1">
                        Album: {item.album}
                      </p>
                    )}
                    {item.duration && (
                      <p className="text-gray-400 text-xs mt-1">
                        Duration: {item.duration}
                      </p>
                    )}
                  </div>
                  {item.spotify_url && (
                    <a
                      href={item.spotify_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-3 px-2 py-1 text-xs font-medium text-green-400 hover:text-green-300 border border-green-400 hover:border-green-300 rounded transition-colors duration-200"
                    >
                      Open in Spotify
                    </a>
                  )}
                </div>
                {item.id && type === "tracks" && (
                  <div className="flex space-x-2 mt-3">
                    <button
                      onClick={() => createPlaylist(`spotify:track:${item.id}`)}
                      className="px-3 py-1 text-xs font-medium text-white bg-gray-700 hover:bg-gray-600 rounded-md transition-colors duration-200"
                    >
                      Create Playlist
                    </button>
                    <button
                      onClick={() => addToPlaylist(`spotify:track:${item.id}`)}
                      className="px-3 py-1 text-xs font-medium text-white bg-green-600 hover:bg-green-700 rounded-md transition-colors duration-200"
                    >
                      Add to Playlist
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-400 text-sm">No results found</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Search Section */}
      <div>
        <h4 className="text-lg font-semibold text-white mb-4">Search Music</h4>
        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={searchType}
            onChange={(e) => setSearchType(e.target.value as any)}
            className="px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
          >
            <option value="tracks">Tracks</option>
            <option value="albums">Albums</option>
            <option value="playlists">Playlists</option>
            <option value="episodes">Episodes</option>
          </select>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search for music..."
            className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
            onKeyPress={(e) => e.key === "Enter" && handleSearch()}
          />
          <button
            onClick={handleSearch}
            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 focus:ring-offset-gray-800"
          >
            Search
          </button>
        </div>
      </div>

      {/* Playlist Actions */}
      <div>
        <h4 className="text-lg font-semibold text-white mb-4">
          Playlist Actions
        </h4>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => sendCommand("create a new playlist")}
            className="px-4 py-3 bg-gray-800 hover:bg-gray-700 text-white font-medium rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 focus:ring-offset-gray-900"
          >
            Create New Playlist
          </button>
          <button
            onClick={() => sendCommand("show my playlists")}
            className="px-4 py-3 bg-gray-700 hover:bg-gray-600 text-white font-medium rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 focus:ring-offset-gray-900"
          >
            View My Playlists
          </button>
        </div>
      </div>

      {/* Search Results */}
      {renderSearchResults()}
    </div>
  );
};

export default SpotifyControlPanel;

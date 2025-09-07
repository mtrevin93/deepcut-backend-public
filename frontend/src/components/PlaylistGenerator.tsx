import React, { useState, useRef, useEffect } from "react";
import { AVAILABLE_MODELS } from "../types/playlist";
import { useAuth } from "../contexts/AuthContext";

interface GeneratedSong {
  title: string;
  artist: string;
  genre?: string;
  year?: number;
  mood?: string;
  reason?: string;
  album?: string;
  popularity?: number;
  spotify_url?: string;
  uri?: string;
  id?: string;
  originalSuggestion?: any;
}

interface PlaylistResult {
  playlist: {
    id?: string;
    name: string;
    description: string;
    totalSongs?: number;
    tracks_added?: number;
    genres?: string[];
    moods?: string[];
    public?: boolean;
    spotify_url?: string;
  };
  songs: GeneratedSong[];
  notFoundSongs?: GeneratedSong[];
  modelUsed: string;
  parameters: {
    model: string;
    temperature: number;
    maxTokens?: number;
    topP?: number;
    frequencyPenalty?: number;
    presencePenalty?: number;
  };
  success: boolean;
}

interface PlaylistGeneratorProps {
  onClose: () => void;
}

const PlaylistGenerator: React.FC<PlaylistGeneratorProps> = ({ onClose }) => {
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<PlaylistResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { spotifyToken } = useAuth();

  // Model parameters
  const [selectedModel, setSelectedModel] = useState<string>("gpt-4o");
  const [temperature, setTemperature] = useState<number>(0.8);
  const [songCount, setSongCount] = useState<number>(15);
  const [includeReasons, setIncludeReasons] = useState<boolean>(true);
  const [focusOnDeepCuts, setFocusOnDeepCuts] = useState<boolean>(true);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height =
        textareaRef.current.scrollHeight + "px";
    }
  }, [prompt]);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError("Please enter a playlist prompt");
      return;
    }

    setIsGenerating(true);
    setError(null);
    setResult(null);

    try {
      // Send the user's prompt directly - the chat endpoint will automatically generate a playlist
      const chatMessage = prompt.trim();

      const response = await fetch("/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: chatMessage,
          sessionId: "playlist-generator",
          spotifyToken,
          userId: "playlist-user", // You might want to get this from auth context
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // Handle streaming response
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("No response body");
      }

      let fullResponse = "";
      let toolResults: any[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = new TextDecoder().decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === "tool_results") {
                toolResults = data.data;
              } else if (data.type === "complete") {
                fullResponse = data.data.fullResponse;
              } else if (data.type === "error") {
                throw new Error(data.data.message);
              }
            } catch (parseError) {
              // Skip invalid JSON lines
            }
          }
        }
      }

      // Look for playlist generation results in tool results
      const playlistResult = toolResults.find(
        (result) =>
          result.toolName === "createDeepCutsPlaylist" && result.result
      );

      if (playlistResult && playlistResult.result) {
        // Process playlist result
        setResult(playlistResult.result);
      } else {
        // Fallback: show the chat response
        setResult({
          playlist: {
            name: "Generated Playlist",
            description: fullResponse,
            totalSongs: songCount,
          },
          songs: [],
          modelUsed: selectedModel,
          parameters: {
            model: selectedModel,
            temperature,
            maxTokens: 2000,
            topP: 0.9,
            frequencyPenalty: 0,
            presencePenalty: 0,
          },
          success: true,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopySongs = () => {
    if (!result || !result.songs) return;

    const songList = result.songs
      .map((song, index) => `${index + 1}. ${song.title} - ${song.artist}`)
      .join("\n");

    navigator.clipboard.writeText(songList);
  };

  const selectedModelInfo = AVAILABLE_MODELS.find(
    (m) => m.id === selectedModel
  );

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-lg w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-700">
          <div>
            <h2 className="text-xl font-bold text-white">
              AI Playlist Generator
            </h2>
            <p className="text-sm text-gray-400 mt-1">
              Generate creative playlists with AI using customizable model
              parameters
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 transition-colors"
          >
            <svg
              className="w-5 h-5 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex">
          {/* Left Panel - Controls */}
          <div className="w-80 border-r border-gray-700 p-6 overflow-y-auto">
            <div className="space-y-6">
              {/* Prompt Input */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Playlist Prompt
                </label>
                <textarea
                  ref={textareaRef}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g., 'dark cyberpunk vibes with synthwave', 'chill indie for rainy days', 'aggressive punk for working out'"
                  className="w-full p-3 bg-gray-800 border border-gray-600 rounded-lg text-white placeholder-gray-400 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  rows={4}
                />
              </div>

              {/* Model Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  AI Model
                </label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full p-3 bg-gray-800 border border-gray-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  {AVAILABLE_MODELS.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.name}
                    </option>
                  ))}
                </select>
                {selectedModelInfo && (
                  <p className="text-xs text-gray-400 mt-1">
                    {selectedModelInfo.description}
                  </p>
                )}
              </div>

              {/* Temperature Slider */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Creativity Level: {temperature.toFixed(1)}
                </label>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
                />
                <div className="flex justify-between text-xs text-gray-400 mt-1">
                  <span>Focused</span>
                  <span>Creative</span>
                </div>
              </div>

              {/* Song Count */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Number of Songs: {songCount}
                </label>
                <input
                  type="range"
                  min="5"
                  max="50"
                  value={songCount}
                  onChange={(e) => setSongCount(parseInt(e.target.value))}
                  className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
                />
                <div className="flex justify-between text-xs text-gray-400 mt-1">
                  <span>5</span>
                  <span>50</span>
                </div>
              </div>

              {/* Options */}
              <div className="space-y-3">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={includeReasons}
                    onChange={(e) => setIncludeReasons(e.target.checked)}
                    className="w-4 h-4 text-blue-600 bg-gray-800 border-gray-600 rounded focus:ring-blue-500 focus:ring-2"
                  />
                  <span className="ml-2 text-sm text-gray-300">
                    Include reasoning for each song
                  </span>
                </label>

                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={focusOnDeepCuts}
                    onChange={(e) => setFocusOnDeepCuts(e.target.checked)}
                    className="w-4 h-4 text-blue-600 bg-gray-800 border-gray-600 rounded focus:ring-blue-500 focus:ring-2"
                  />
                  <span className="ml-2 text-sm text-gray-300">
                    Focus on deep cuts & underground
                  </span>
                </label>
              </div>

              {/* Spotify Connection Notice */}
              {!spotifyToken && (
                <div className="bg-yellow-900/20 border border-yellow-500/50 rounded-lg p-3">
                  <p className="text-yellow-400 text-sm">
                    ⚠️ Connect your Spotify account to create actual playlists.
                    Without it, you'll only get song suggestions.
                  </p>
                </div>
              )}

              {/* Generate Button */}
              <button
                onClick={handleGenerate}
                disabled={isGenerating || !prompt.trim()}
                className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors"
              >
                {isGenerating ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Generating...
                  </div>
                ) : spotifyToken ? (
                  "Generate & Create Spotify Playlist"
                ) : (
                  "Generate Song List"
                )}
              </button>
            </div>
          </div>

          {/* Right Panel - Results */}
          <div className="flex-1 p-6 overflow-y-auto">
            {error && (
              <div className="bg-red-900/20 border border-red-500/50 rounded-lg p-4 mb-4">
                <p className="text-red-400">{error}</p>
              </div>
            )}

            {result && result.playlist && result.songs && (
              <div className="space-y-6">
                {/* Playlist Info */}
                <div className="bg-gray-800 rounded-lg p-4">
                  <h3 className="text-lg font-semibold text-white mb-2">
                    {result.playlist?.name || "Generated Playlist"}
                  </h3>
                  <p className="text-gray-300 mb-3">
                    {result.playlist?.description || "A curated playlist"}
                  </p>

                  <div className="flex flex-wrap gap-2 mb-3">
                    {result.playlist?.genres?.map((genre, index) => (
                      <span
                        key={index}
                        className="px-2 py-1 bg-blue-600/20 text-blue-400 text-xs rounded-full"
                      >
                        {genre}
                      </span>
                    )) || []}
                  </div>

                  <div className="flex items-center justify-between text-sm text-gray-400">
                    <span>
                      {result.playlist?.tracks_added ||
                        result.playlist?.totalSongs ||
                        result.songs?.length ||
                        0}{" "}
                      songs
                    </span>
                    <span>Model: {result.modelUsed}</span>
                  </div>

                  {/* Multi-platform playlist links */}
                  {result.playlists && result.playlists.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {result.playlists.map((playlist: any, index: number) => (
                        <div key={index}>
                          {playlist.platform === 'spotify' && (
                            <a
                              href={playlist.spotify_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center px-3 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg transition-colors"
                            >
                              <svg
                                className="w-4 h-4 mr-2"
                                fill="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.42 1.56-.299.421-1.02.599-1.559.3z" />
                              </svg>
                              Open in Spotify
                            </a>
                          )}
                          {playlist.platform === 'apple_music' && (
                            <a
                              href={playlist.apple_music_url || `https://music.apple.com/library/playlist/${playlist.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center px-3 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition-colors"
                            >
                              <svg
                                className="w-4 h-4 mr-2"
                                fill="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/>
                              </svg>
                              Open in Apple Music
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {/* Fallback for old response format */}
                  {result.playlist?.spotify_url && !result.playlists && (
                    <div className="mt-3">
                      <a
                        href={result.playlist.spotify_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center px-3 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg transition-colors"
                      >
                        <svg
                          className="w-4 h-4 mr-2"
                          fill="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.42 1.56-.299.421-1.02.599-1.559.3z" />
                        </svg>
                        Open in Spotify
                      </a>
                    </div>
                  )}
                </div>

                {/* Songs List */}
                <div className="bg-gray-800 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-lg font-semibold text-white">
                      Generated Songs
                    </h4>
                    <button
                      onClick={handleCopySongs}
                      className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-white text-sm rounded transition-colors"
                    >
                      Copy List
                    </button>
                  </div>

                  <div className="space-y-3">
                    {result.songs?.map((song, index) => (
                      <div
                        key={index}
                        className="flex items-start space-x-3 p-3 bg-gray-700/50 rounded-lg"
                      >
                        <span className="text-gray-400 text-sm font-mono w-6 flex-shrink-0">
                          {index + 1}.
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center space-x-2">
                            <span className="text-white font-medium">
                              {song.title}
                            </span>
                            <span className="text-gray-400">by</span>
                            <span className="text-blue-400">{song.artist}</span>
                          </div>

                          <div className="flex flex-wrap gap-2 mt-1">
                            {song.album && (
                              <span className="px-2 py-0.5 bg-gray-600 text-gray-300 text-xs rounded">
                                {song.album}
                              </span>
                            )}
                            {song.popularity && (
                              <span className="px-2 py-0.5 bg-blue-600/20 text-blue-400 text-xs rounded">
                                Popularity: {song.popularity}
                              </span>
                            )}
                            {song.spotify_url && (
                              <a
                                href={song.spotify_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2 py-0.5 bg-green-600/20 text-green-400 text-xs rounded hover:bg-green-600/30 transition-colors"
                              >
                                Spotify
                              </a>
                            )}
                          </div>

                          {song.reason && (
                            <p className="text-gray-400 text-sm mt-2 italic">
                              {song.reason}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Not Found Songs */}
                {result.notFoundSongs && result.notFoundSongs.length > 0 && (
                  <div className="bg-gray-800 rounded-lg p-4">
                    <h4 className="text-lg font-semibold text-white mb-4">
                      Songs Not Found on Spotify ({result.notFoundSongs.length})
                    </h4>

                    <div className="space-y-2">
                      {result.notFoundSongs.map((song, index) => (
                        <div
                          key={index}
                          className="flex items-center space-x-3 p-2 bg-gray-700/30 rounded"
                        >
                          <span className="text-gray-400 text-sm font-mono w-6 flex-shrink-0">
                            {index + 1}.
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-2">
                              <span className="text-gray-300 font-medium">
                                {song.title}
                              </span>
                              <span className="text-gray-500">by</span>
                              <span className="text-gray-400">
                                {song.artist}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {isGenerating && (
              <div className="flex items-center justify-center h-64 text-gray-400">
                <div className="text-center">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
                  <p>Generating your AI-curated playlist...</p>
                </div>
              </div>
            )}

            {!result && !error && !isGenerating && (
              <div className="flex items-center justify-center h-64 text-gray-400">
                <div className="text-center">
                  <svg
                    className="w-12 h-12 mx-auto mb-4 text-gray-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
                    />
                  </svg>
                  <p>
                    Enter a prompt and click "Generate Playlist" to create your
                    AI-curated playlist
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlaylistGenerator;

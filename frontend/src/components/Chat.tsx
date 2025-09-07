import React, { useState, useRef, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";

interface PlaylistData {
  platform: "spotify" | "apple_music";
  id: string;
  name: string;
  external_urls?: {
    spotify?: string;
  };
  href?: string;
  tracks_added?: number;
  trackCount?: number;
  tracks?: any[];
  notFoundSongs?: any[];
}

interface Message {
  type: "user" | "assistant" | "system";
  content: string;
  playlists?: PlaylistData[];
}

interface ChatProps {
  sessionId?: string;
  onSessionChange?: (sessionId: string) => void;
}

const PlaylistButton: React.FC<{ playlist: PlaylistData }> = ({ playlist }) => {
  const getPlaylistUrl = () => {
    if (playlist.platform === "spotify" && playlist.external_urls?.spotify) {
      return playlist.external_urls.spotify;
    } else if (playlist.platform === "spotify" && playlist.spotify_url) {
      return playlist.spotify_url;
    } else if (playlist.platform === "apple_music") {
      // For Apple Music, use web URL or provided apple_music_url
      if (playlist.apple_music_url) {
        return playlist.apple_music_url;
      } else if (playlist.id) {
        return `https://music.apple.com/library/playlist/${playlist.id}`;
      }
    }
    return null;
  };

  const getPlatformIcon = () => {
    if (playlist.platform === "spotify") {
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.42 1.56-.299.421-1.02.599-1.559.3z" />
        </svg>
      );
    } else if (playlist.platform === "apple_music") {
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
        </svg>
      );
    }
    return null;
  };

  const getPlatformName = () => {
    return playlist.platform === "spotify" ? "Spotify" : "Apple Music";
  };

  const getTrackCount = () => {
    return (
      playlist.tracks_added ||
      playlist.trackCount ||
      playlist.tracks?.length ||
      0
    );
  };

  const playlistUrl = getPlaylistUrl();

  if (!playlistUrl) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-gray-700 rounded-lg text-gray-400 text-sm">
        {getPlatformIcon()}
        <span>{getPlatformName()}</span>
        <span className="text-xs">({getTrackCount()} tracks)</span>
        {playlist.platform === "apple_music" && (
          <span className="text-xs text-gray-500 ml-1">
            - Added to your Apple Music library
          </span>
        )}
      </div>
    );
  }

  const buttonClass =
    playlist.platform === "spotify"
      ? "flex items-center gap-2 px-4 py-3 bg-green-600 hover:bg-green-700 rounded-lg text-white text-sm font-medium transition-colors duration-200"
      : "flex items-center gap-2 px-4 py-3 bg-red-500 hover:bg-red-600 rounded-lg text-white text-sm font-medium transition-colors duration-200";

  return (
    <a
      href={playlistUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClass}
    >
      {getPlatformIcon()}
      <span>{getPlatformName()}</span>
      <span className="text-xs text-gray-200">({getTrackCount()} tracks)</span>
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
  );
};

const Chat: React.FC<ChatProps> = ({
  sessionId: propSessionId,
  onSessionChange,
}) => {
  const { spotifyToken, user, isAuthenticated } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [debugLogs, setDebugLogs] = useState<any[]>([]);
  const [showDebug, setShowDebug] = useState(false);
  const [sessionId, setSessionId] = useState(() => {
    // Use prop sessionId if provided, otherwise generate or use existing one
    if (propSessionId) {
      return propSessionId;
    }

    // Generate a unique session ID or use existing one from localStorage
    const existingSessionId = localStorage.getItem("deepcuts-session-id");
    if (existingSessionId) {
      return existingSessionId;
    }
    const newSessionId = `web-session-${Date.now()}-${Math.random()
      .toString(36)
      .substr(2, 9)}`;
    localStorage.setItem("deepcuts-session-id", newSessionId);
    return newSessionId;
  });
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Helper function to add debug logs
  const addDebugLog = (type: string, data: any) => {
    const logEntry = {
      id: Date.now() + Math.random(),
      type,
      data,
      timestamp: new Date().toISOString(),
    };
    setDebugLogs((prev) => [...prev, logEntry]);
    console.log(`🔧 [${type}]`, data);
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Handle sessionId changes from props
  useEffect(() => {
    if (propSessionId && propSessionId !== sessionId) {
      setSessionId(propSessionId);
      setMessages([]); // Clear messages when switching sessions
    }
  }, [propSessionId, sessionId]);

  // Load conversation history on component mount
  useEffect(() => {
    const loadConversationHistory = async () => {
      if (!isAuthenticated || !user) {
        console.log("User not authenticated, skipping history load");
        return;
      }

      try {
        const response = await fetch(
          `/chat/history/${sessionId}?userId=${user.id}`
        );
        if (response.ok) {
          const history = await response.json();
          if (history.messages && history.messages.length > 0) {
            setMessages(history.messages);
          }
        }
      } catch (error) {
        console.log("Error loading conversation history:", error);
        // This is fine - just means it's a new conversation
      }
    };

    loadConversationHistory();
  }, [sessionId, isAuthenticated, user]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    console.log("Send message clicked:", {
      isAuthenticated,
      user: !!user,
    });

    if (!isAuthenticated || !user) {
      setMessages((prev) => [
        ...prev,
        {
          type: "system",
          content: "Please connect to Spotify first to start chatting.",
        },
      ]);
      return;
    }

    const userMessage: Message = { type: "user", content: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      addDebugLog("REQUEST", {
        message: input,
        sessionId: sessionId,
        userId: user.id,
      });

      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: input,
          sessionId: sessionId,
          spotifyToken: spotifyToken,
          userId: user.id,
        }),
      });

      addDebugLog("RESPONSE", {
        status: response.status,
        statusText: response.statusText,
        headers: Object.fromEntries(response.headers.entries()),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let assistantMessage = "";

      if (!reader) {
        console.error("❌ No response body reader available");
        return;
      }

      addDebugLog("STREAMING_START", { chunkCount: 0 });

      // Add empty assistant message that we'll update
      setMessages((prev) => [...prev, { type: "assistant", content: "" }]);

      let chunkCount = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          addDebugLog("STREAMING_COMPLETE", { totalChunks: chunkCount });
          break;
        }

        chunkCount++;
        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        // Chunk processing - no logging for individual chunks

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));

              // Parse data without logging each individual data packet

              if (data.type === "text_delta") {
                assistantMessage += data.data;
                setMessages((prev) => {
                  const newMessages = [...prev];
                  newMessages[newMessages.length - 1].content =
                    assistantMessage;
                  return newMessages;
                });
              } else if (data.type === "tool_results") {
                // Enhanced tool results logging
                const toolResults = data.data;
                addDebugLog("TOOL_RESULTS", {
                  count: toolResults?.length || 0,
                  results: toolResults,
                  firstResult: toolResults?.[0],
                  firstResultToolName: toolResults?.[0]?.toolName,
                  firstResultSuccess: toolResults?.[0]?.success,
                });

                if (toolResults && toolResults.length > 0) {
                  // Process tool results without individual logging
                  toolResults.forEach(() => {
                    // Process each tool result silently
                  });

                  // Look for playlist creation results
                  const playlistResult = toolResults.find(
                    (result: any) =>
                      result.toolName === "createMultiPlatformPlaylist" &&
                      (result.output?.playlists ||
                        result.result?.playlists ||
                        result.playlists)
                  );

                  addDebugLog("PLAYLIST_SEARCH", {
                    foundResult: !!playlistResult,
                    resultToolName: playlistResult?.toolName,
                    resultSuccess: playlistResult?.success,
                    outputPlaylists: playlistResult?.output?.playlists,
                    resultPlaylists: playlistResult?.result?.playlists,
                    allToolNames: toolResults.map((r: any) => r.toolName),
                  });

                  if (
                    playlistResult?.output?.playlists ||
                    playlistResult?.result?.playlists ||
                    playlistResult?.playlists
                  ) {
                    const playlists =
                      playlistResult.output?.playlists ||
                      playlistResult.result?.playlists ||
                      playlistResult.playlists;
                    addDebugLog("PLAYLIST_DATA", {
                      playlists: playlists,
                      success: playlistResult.success,
                    });

                    setMessages((prev) => {
                      const newMessages = [...prev];
                      const lastMessage = newMessages[newMessages.length - 1];
                      if (lastMessage && lastMessage.type === "assistant") {
                        lastMessage.playlists = playlists;
                      }
                      return newMessages;
                    });
                  }
                }
              } else if (data.type === "error") {
                addDebugLog("ERROR", { error: data.data });
                setMessages((prev) => [
                  ...prev,
                  {
                    type: "system",
                    content: `Error: ${data.data.message}`,
                  },
                ]);
              }
            } catch (e) {
              addDebugLog("PARSE_ERROR", { line: line, error: e });
            }
          }
        }
      }
    } catch (error) {
      addDebugLog("CHAT_ERROR", {
        error: error,
        message: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      });

      setMessages((prev) => [
        ...prev,
        {
          type: "system",
          content: `Error: ${
            error instanceof Error ? error.message : "Unknown error"
          }`,
        },
      ]);
    } finally {
      addDebugLog("REQUEST_COMPLETE", { loading: false });
      setLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearConversation = async () => {
    if (!isAuthenticated || !user) {
      console.error("User not authenticated");
      return;
    }

    try {
      await fetch(`/chat/clear/${sessionId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });

      setMessages([]);

      // Generate a new session ID
      const newSessionId = `web-session-${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)}`;
      localStorage.setItem("deepcuts-session-id", newSessionId);

      // Notify parent component about session change
      if (onSessionChange) {
        onSessionChange(newSessionId);
      } else {
        window.location.reload(); // Fallback to reload if no parent handler
      }
    } catch (error) {
      console.error("Error clearing conversation:", error);
    }
  };

  // Helper function to convert URLs to clickable links
  const renderMessageContent = (content: string) => {
    // URL regex pattern to match various URL formats (including www. and common domains)
    const urlRegex =
      /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?)/g;

    const parts = content.split(urlRegex);

    return parts.map((part, index) => {
      if (urlRegex.test(part)) {
        // Ensure URL has protocol
        const href = part.startsWith("http") ? part : `https://${part}`;

        // Create display text (shorten long URLs)
        const displayText =
          part.length > 50 ? `${part.substring(0, 47)}...` : part;

        // Check if it's a Spotify link
        const isSpotifyLink =
          href.includes("spotify.com") || href.includes("open.spotify.com");

        return (
          <a
            key={index}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={`underline break-all ${
              isSpotifyLink
                ? "text-white hover:text-gray-300"
                : "text-gray-300 hover:text-white"
            }`}
            title={part} // Show full URL on hover
          >
            {isSpotifyLink && (
              <span className="inline-block w-3 h-3 mr-1">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.42 1.56-.299.421-1.02.599-1.559.3z" />
                </svg>
              </span>
            )}
            {displayText}
          </a>
        );
      }
      return part;
    });
  };

  return (
    <div className="flex flex-col h-full bg-black">
      {/* Header with Clear Button */}
      <div className="flex justify-between items-center p-4 border-b border-gray-800">
        <div className="text-sm text-gray-400">
          Session: {sessionId.split("-").slice(-2).join("-")}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowDebug(!showDebug)}
            className={`px-3 py-1 text-xs border border-gray-600/30 rounded-md transition-colors duration-200 ${
              showDebug
                ? "bg-blue-600/20 hover:bg-blue-600/30 text-blue-300"
                : "bg-gray-600/20 hover:bg-gray-600/30 text-gray-300"
            }`}
          >
            {showDebug ? "Hide Debug" : "Show Debug"}
          </button>
          {messages.length > 0 && (
            <button
              onClick={clearConversation}
              className="px-3 py-1 text-xs bg-gray-600/20 hover:bg-gray-600/30 text-gray-300 border border-gray-600/30 rounded-md transition-colors duration-200"
            >
              Clear Conversation
            </button>
          )}
        </div>
      </div>

      {/* Messages Container */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="text-center text-gray-400 italic py-8">
            <div className="text-4xl mb-2">🎵</div>
            <p>Start a conversation with DeepCuts AI...</p>
            <p className="text-sm mt-2">
              Ask me to create playlists, discover new music, or analyze your
              taste!
            </p>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${
              message.type === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-2xl px-4 py-3 rounded-lg ${
                message.type === "user"
                  ? "bg-gray-800 text-white border border-gray-700"
                  : message.type === "assistant"
                  ? "bg-gray-900 text-white border border-gray-700"
                  : "bg-gray-700 text-gray-200 border border-gray-600"
              }`}
            >
              <div className="text-xs font-semibold mb-1 opacity-70">
                {message.type === "user"
                  ? "You"
                  : message.type === "assistant"
                  ? "DeepCuts AI"
                  : "System"}
              </div>
              <div className="text-sm whitespace-pre-wrap">
                {renderMessageContent(message.content)}
              </div>

              {/* Playlist buttons */}
              {message.playlists && message.playlists.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-600">
                  <div className="text-xs text-gray-400 mb-2">
                    Created playlists:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {message.playlists.map((playlist, playlistIndex) => (
                      <PlaylistButton key={playlistIndex} playlist={playlist} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-gray-700 text-white px-4 py-3 rounded-lg max-w-2xl">
              <div className="flex items-center space-x-2">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                <span className="text-sm">AI is thinking...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Debug Panel */}
      {showDebug && (
        <div className="border-t border-gray-800 bg-gray-900 max-h-64 overflow-y-auto">
          <div className="p-3 border-b border-gray-700 flex justify-between items-center">
            <h3 className="text-sm font-semibold text-white">Debug Logs</h3>
            <div className="flex gap-2">
              <button
                onClick={() => setDebugLogs([])}
                className="text-xs px-2 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded"
              >
                Clear
              </button>
              <button
                onClick={() => setShowDebug(false)}
                className="text-xs px-2 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded"
              >
                Hide
              </button>
            </div>
          </div>
          <div className="p-3 space-y-2">
            {debugLogs.length === 0 ? (
              <div className="text-gray-400 text-sm">No debug logs yet...</div>
            ) : (
              debugLogs.map((log) => (
                <div key={log.id} className="text-xs">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-gray-400">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                    <span className="px-2 py-0.5 bg-gray-700 text-gray-300 rounded text-xs">
                      {log.type}
                    </span>
                  </div>
                  <pre className="text-gray-300 bg-gray-800 p-2 rounded text-xs overflow-x-auto">
                    {JSON.stringify(log.data, null, 2)}
                  </pre>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Input Area */}
      <div className="p-4 border-t border-gray-800">
        <div className="flex gap-3">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyPress}
            placeholder="Ask about music, artists, or create playlists..."
            className="flex-1 min-h-[48px] px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-transparent resize-none"
            disabled={loading}
            rows={1}
          />
          <button
            onClick={sendMessage}
            disabled={loading || !input.trim()}
            className="px-6 py-3 bg-gray-800 hover:bg-gray-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 focus:ring-offset-black"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Chat;

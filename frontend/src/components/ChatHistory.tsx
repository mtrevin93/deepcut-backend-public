import React, { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";

interface ChatSession {
  id: string;
  session_id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
}

interface ChatHistoryProps {
  onLoadChat: (sessionId: string) => void;
  currentSessionId: string;
}

const ChatHistory: React.FC<ChatHistoryProps> = ({
  onLoadChat,
  currentSessionId,
}) => {
  const { user, isAuthenticated } = useAuth();
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load chat history when component mounts or user changes
  useEffect(() => {
    const loadChatHistory = async () => {
      if (!isAuthenticated || !user) {
        setChats([]);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`/api/chats?userId=${user.id}`);
        if (response.ok) {
          const chatData = await response.json();
          setChats(chatData);
        } else {
          throw new Error("Failed to load chat history");
        }
      } catch (err) {
        console.error("Error loading chat history:", err);
        setError("Failed to load chat history");
      } finally {
        setLoading(false);
      }
    };

    loadChatHistory();
  }, [isAuthenticated, user]);

  const deleteChat = async (chatId: string, sessionId: string) => {
    if (!isAuthenticated || !user) {
      return;
    }

    try {
      const response = await fetch(`/api/chats/${chatId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });

      if (response.ok) {
        // Remove from local state
        setChats((prev) => prev.filter((chat) => chat.id !== chatId));

        // If this was the current session, clear it
        if (sessionId === currentSessionId) {
          onLoadChat("");
        }
      } else {
        throw new Error("Failed to delete chat");
      }
    } catch (err) {
      console.error("Error deleting chat:", err);
      setError("Failed to delete chat");
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60);

    if (diffInHours < 24) {
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    } else if (diffInHours < 24 * 7) {
      return date.toLocaleDateString([], { weekday: "short" });
    } else {
      return date.toLocaleDateString([], { month: "short", day: "numeric" });
    }
  };

  const getChatTitle = (chat: ChatSession) => {
    if (chat.title) {
      return chat.title;
    }
    // Generate a title from session ID
    const sessionParts = chat.session_id.split("-");
    return `Chat ${sessionParts[sessionParts.length - 1]}`;
  };

  if (!isAuthenticated || !user) {
    return (
      <div className="p-6 text-center text-gray-400">
        <div className="text-4xl mb-2">💬</div>
        <p>Connect to Spotify to view your chat history</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-6 border-b border-gray-800">
        <h2 className="text-lg font-semibold text-white">Chat History</h2>
        <p className="text-sm text-gray-400 mt-1">
          Your previous conversations
        </p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {loading && (
          <div className="p-6 text-center">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white mx-auto mb-2"></div>
            <p className="text-gray-400 text-sm">Loading chats...</p>
          </div>
        )}

        {error && (
          <div className="p-6 text-center">
            <div className="text-gray-300 text-sm mb-2">{error}</div>
            <button
              onClick={() => window.location.reload()}
              className="text-xs text-gray-400 hover:text-gray-300 underline"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && chats.length === 0 && (
          <div className="p-6 text-center text-gray-400">
            <div className="text-4xl mb-2">📝</div>
            <p className="text-sm">No chat history yet</p>
            <p className="text-xs mt-1">Start a conversation to see it here</p>
          </div>
        )}

        {!loading && !error && chats.length > 0 && (
          <div className="p-4 space-y-2">
            {chats.map((chat) => (
              <div
                key={chat.id}
                className={`group relative p-3 rounded-lg border transition-all duration-200 cursor-pointer ${
                  chat.session_id === currentSessionId
                    ? "bg-gray-700 border-gray-600"
                    : "bg-gray-800/50 border-gray-700 hover:bg-gray-700/50 hover:border-gray-600"
                }`}
                onClick={() => onLoadChat(chat.session_id)}
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-medium text-white truncate">
                      {getChatTitle(chat)}
                    </h3>
                    <p className="text-xs text-gray-400 mt-1">
                      {formatDate(chat.updated_at)}
                    </p>
                  </div>

                  {/* Delete button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteChat(chat.id, chat.session_id);
                    }}
                    className="opacity-0 group-hover:opacity-100 ml-2 p-1 text-gray-400 hover:text-white transition-all duration-200"
                    title="Delete chat"
                  >
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </div>

                {/* Current session indicator */}
                {chat.session_id === currentSessionId && (
                  <div className="absolute top-2 right-2">
                    <div className="w-2 h-2 bg-white rounded-full"></div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-gray-800">
        <button
          onClick={() => onLoadChat("")}
          className="w-full px-4 py-2 text-sm font-medium text-white bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 focus:ring-offset-gray-900"
        >
          Start New Chat
        </button>
      </div>
    </div>
  );
};

export default ChatHistory;

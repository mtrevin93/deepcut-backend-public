import { useState, useEffect } from "react";
import SpotifyAuth from "./components/SpotifyAuth";
import { AppleMusicAuth } from "./components/AppleMusicAuth";
import AuthForm from "./components/AuthForm";
import ChatHistory from "./components/ChatHistory";
import Chat from "./components/Chat";
import AnimatedTagline from "./components/AnimatedTagline";
import PlaylistGenerator from "./components/PlaylistGenerator";
import UserPlaylistTester from "./components/UserPlaylistTester";
import { AuthProvider, useAuth } from "./contexts/AuthContext";

function AppContent() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string>("");
  const [showPlaylistGenerator, setShowPlaylistGenerator] = useState(false);
  const [showUserPlaylistTester, setShowUserPlaylistTester] = useState(false);
  const { isAuthenticated, isLoading } = useAuth();

  // Create a new chat session on initial load
  useEffect(() => {
    if (isAuthenticated && !currentSessionId) {
      const newSessionId = `web-session-${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)}`;
      setCurrentSessionId(newSessionId);
    }
  }, [isAuthenticated, currentSessionId]);

  const handleLoadChat = (sessionId: string) => {
    if (sessionId === "") {
      // Start new chat
      const newSessionId = `web-session-${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)}`;
      setCurrentSessionId(newSessionId);
    } else {
      setCurrentSessionId(sessionId);
    }
    setSidebarOpen(false); // Close sidebar after selection
  };

  // Show loading screen
  if (isLoading) {
    return (
      <div className="h-screen bg-black text-white flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
      </div>
    );
  }

  // Show auth form if not authenticated
  if (!isAuthenticated) {
    return <AuthForm />;
  }

  // Show main app if authenticated
  return (
    <div className="h-screen bg-black text-white flex flex-col overflow-hidden">
      {/* Sticky Header */}
      <header
        className="sticky top-0 z-50 border-b border-gray-800 bg-black/95 backdrop-blur supports-[backdrop-filter]:bg-black/60"
        style={{
          borderBottom: "1px solid #374151",
          backgroundColor: "rgba(0, 0, 0, 0.95)",
        }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center space-x-4">
              {/* Sidebar Toggle Button */}
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 transition-colors duration-200"
                aria-label="Toggle chat history"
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
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </button>
              <div className="flex-shrink-0">
                <h1 className="text-xl font-bold text-white">Deep Cuts</h1>
              </div>
              <div className="hidden sm:block">
                <div className="text-sm text-gray-400 italic">
                  <AnimatedTagline />
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <button
                onClick={() => setShowPlaylistGenerator(true)}
                className="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white font-medium rounded-lg transition-colors duration-200"
              >
                <div className="flex items-center space-x-2">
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
                      d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
                    />
                  </svg>
                  <span className="hidden sm:inline">AI Playlist</span>
                </div>
              </button>
              <button
                onClick={() => setShowUserPlaylistTester(true)}
                className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors duration-200"
              >
                <div className="flex items-center space-x-2">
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
                      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                    />
                  </svg>
                  <span className="hidden sm:inline">User Test</span>
                </div>
              </button>
              <SpotifyAuth />
              <AppleMusicAuth />
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <div
          className={`fixed inset-y-0 left-0 z-40 w-80 bg-black border-r border-gray-800 transform transition-transform duration-300 ease-in-out ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          style={{
            top: "64px",
            backgroundColor: "#000000",
            borderRight: "1px solid #374151",
          }}
        >
          <div className="flex flex-col h-full">
            <div className="p-6 border-b border-gray-800">
              <h2 className="text-lg font-semibold text-white">Chat History</h2>
              <p className="text-sm text-gray-400 mt-1">
                Your previous conversations
              </p>
            </div>
            <div className="flex-1 overflow-y-auto">
              <ChatHistory
                onLoadChat={handleLoadChat}
                currentSessionId={currentSessionId}
              />
            </div>
          </div>
        </div>

        {/* Sidebar Overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
            style={{ top: "64px" }}
          />
        )}

        {/* Main Content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Chat Interface - Fullscreen */}
          <div className="flex-1 flex flex-col overflow-hidden p-2">
            <div className="flex-1 overflow-hidden">
              <Chat
                sessionId={currentSessionId}
                onSessionChange={setCurrentSessionId}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Playlist Generator Modal */}
      {showPlaylistGenerator && (
        <PlaylistGenerator onClose={() => setShowPlaylistGenerator(false)} />
      )}

      {/* User Playlist Tester Modal */}
      {showUserPlaylistTester && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            {/* Background overlay */}
            <div
              className="fixed inset-0 bg-black/75 transition-opacity"
              onClick={() => setShowUserPlaylistTester(false)}
            />

            {/* Modal panel */}
            <div className="inline-block align-bottom bg-gray-900 rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-4xl sm:w-full">
              <div className="bg-gray-900 px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-medium text-white">
                    User-Based Playlist Generator Test
                  </h3>
                  <button
                    onClick={() => setShowUserPlaylistTester(false)}
                    className="text-gray-400 hover:text-white transition-colors"
                  >
                    <svg
                      className="w-6 h-6"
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
                <UserPlaylistTester />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;

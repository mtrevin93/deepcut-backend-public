import React, { useState } from "react";
import { useAuth } from "../contexts/AuthContext";

const ToolTester: React.FC = () => {
  const { spotifyToken } = useAuth();
  const [results, setResults] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const testTools = [
    { name: "Search Music", command: "search for The Beatles" },
    { name: "Top Tracks", command: "get my top tracks" },
    { name: "My Playlists", command: "get my playlists" },
    { name: "Saved Tracks", command: "show me my saved tracks" },
    { name: "Recently Played", command: "what did I listen to recently?" },
    {
      name: "Create Playlist",
      command: "create a new playlist called 'AI Generated'",
    },
    { name: "Music Analysis", command: "analyze my music taste" },
    {
      name: "Discover Artists",
      command: "recommend new artists based on my taste",
    },
    {
      name: "Genre Mix",
      command: "create a playlist mixing rock and electronic",
    },
    { name: "Mood Playlist", command: "create a workout playlist" },
  ];

  const testTool = async (command: string) => {
    if (!spotifyToken && command.includes("my")) {
      setResults("Please connect to Spotify first for personal data commands.");
      return;
    }

    setLoading(true);
    setResults("Testing...");

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: command,
          sessionId: "tool-test",
          spotifyToken: spotifyToken,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullResponse = "";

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

              if (data.type === "text_delta") {
                fullResponse += data.data;
                setResults(fullResponse);
              } else if (data.type === "tool_results") {
                setResults(
                  (prev) =>
                    prev +
                    "\n\nTool Results: " +
                    JSON.stringify(data.data, null, 2)
                );
              } else if (data.type === "error") {
                setResults(`Error: ${data.data.message}`);
              }
            } catch (e) {
              console.error("Error parsing response:", e);
            }
          }
        }
      }
    } catch (error) {
      console.error("Test error:", error);
      setResults(
        `Error: ${error instanceof Error ? error.message : "Unknown error"}`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {testTools.map((tool) => (
          <button
            key={tool.name}
            onClick={() => testTool(tool.command)}
            disabled={loading}
            className="px-3 py-2 text-xs font-medium text-white bg-gray-700 hover:bg-gray-600 disabled:bg-gray-800 disabled:cursor-not-allowed rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 focus:ring-offset-gray-900"
          >
            {tool.name}
          </button>
        ))}
      </div>

      <div>
        <h4 className="text-lg font-semibold text-white mb-3">Test Results:</h4>
        <div className="bg-gray-800/50 rounded-lg border border-gray-700 p-4 max-h-80 overflow-auto">
          <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono">
            {results || "Click a button above to test a tool..."}
          </pre>
        </div>
      </div>
    </div>
  );
};

export default ToolTester;

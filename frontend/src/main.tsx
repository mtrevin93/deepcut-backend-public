import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Initialize Apple MusicKit when the page loads
declare global {
  interface Window {
    MusicKit: any;
  }
}

// Function to initialize MusicKit
const initializeMusicKit = async () => {
  console.log("🍎 Starting MusicKit initialization...");
  console.log("MusicKit available:", !!window.MusicKit);

  if (window.MusicKit) {
    try {
      console.log("🍎 Fetching developer token...");
      // Get developer token from our backend
      const response = await fetch("/api/apple-music/developer-token");
      console.log("🍎 Developer token response status:", response.status);

      const data = await response.json();
      console.log("🍎 Developer token data:", data);

      if (data.token) {
        console.log("🍎 Configuring MusicKit...");
        await window.MusicKit.configure({
          developerToken: data.token,
          app: {
            name: "Deep Cuts",
            build: "1.0.0",
          },
        });
        console.log("🍎 MusicKit initialized successfully");
        console.log("🍎 MusicKit instance:", window.MusicKit.getInstance());
      } else {
        console.warn("⚠️ No Apple Music developer token available");
      }
    } catch (error) {
      console.error("❌ Failed to initialize MusicKit:", error);
    }
  } else {
    console.warn("⚠️ MusicKit not loaded");
  }
};

// Initialize MusicKit when the script loads
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeMusicKit);
} else {
  initializeMusicKit();
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

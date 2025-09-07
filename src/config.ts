export const secrets = {
  SUPABASE_URL: process.env.SUPABASE_URL || "https://your-project-id.supabase.co",
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || "your_supabase_anon_key_here",
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || "your_openai_api_key_here",
  SPOTIFY_CLIENT_ID: process.env.SPOTIFY_CLIENT_ID || "your_spotify_client_id_here",
  SPOTIFY_CLIENT_SECRET: process.env.SPOTIFY_CLIENT_SECRET || "your_spotify_client_secret_here",
  LAST_FM_SHARED: process.env.LAST_FM_SHARED || "your_lastfm_shared_secret_here",
  LASTFM_API_KEY: process.env.LASTFM_API_KEY || "your_lastfm_api_key_here",
  // Apple Music API Configuration
  APPLE_MUSIC_TEAM_ID: process.env.APPLE_MUSIC_TEAM_ID || "your_apple_music_team_id_here",
  APPLE_MUSIC_KEY_ID: process.env.APPLE_MUSIC_KEY_ID || "your_apple_music_key_id_here",
  APPLE_MUSIC_PRIVATE_KEY: process.env.APPLE_MUSIC_PRIVATE_KEY || "your_apple_music_private_key_here",
};

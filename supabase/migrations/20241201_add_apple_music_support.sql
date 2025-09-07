-- Add Apple Music support to the users table
-- This migration adds fields to support Apple Music integration alongside Spotify

-- Add Apple Music specific columns to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS apple_music_user_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS apple_music_profile_url TEXT;

-- Add indexes for Apple Music fields
CREATE INDEX IF NOT EXISTS idx_users_apple_music_user_id ON users(apple_music_user_id);

-- Create Apple Music refresh tokens table (for user tokens if needed)
CREATE TABLE IF NOT EXISTS apple_music_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  music_user_token TEXT NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for Apple Music tokens
CREATE INDEX IF NOT EXISTS idx_apple_music_tokens_user_id ON apple_music_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_apple_music_tokens_expires_at ON apple_music_tokens(expires_at);

-- Enable RLS for Apple Music tokens
ALTER TABLE apple_music_tokens ENABLE ROW LEVEL SECURITY;

-- Apple Music tokens policies
CREATE POLICY "Users can manage own apple music tokens" ON apple_music_tokens
  FOR ALL USING (user_id = auth.uid());

-- Add trigger for updating timestamps on Apple Music tokens
CREATE TRIGGER update_apple_music_tokens_updated_at BEFORE UPDATE ON apple_music_tokens
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Update the metadata JSONB structure to support blended music data
-- The metadata column will now support:
-- {
--   "spotify_data": { ... existing Spotify data ... },
--   "apple_music_data": { 
--     "profile": { "id": "...", "handle": "..." },
--     "library_songs": [...],
--     "library_playlists": [...],
--     "recommendations": [...],
--     "stats": {
--       "favorite_genres": { "rock": 15, "pop": 10 },
--       "top_artists": { "Artist Name": 5 },
--       "total_tracks": 100,
--       "total_playlists": 10
--     }
--   },
--   "blended_music_data": {
--     "favorite_genres": ["rock", "pop", "jazz"],
--     "top_tracks": [
--       { "name": "Song", "artist": "Artist", "source": "spotify|apple_music" }
--     ],
--     "blended_stats": {
--       "total_spotify_tracks": 50,
--       "total_apple_music_tracks": 100,
--       "common_genres": ["rock", "pop"],
--       "common_artists": ["Artist Name"]
--     }
--   },
--   "last_spotify_sync": "2024-01-01T00:00:00Z",
--   "last_apple_music_sync": "2024-01-01T00:00:00Z"
-- }

-- Add comment to document the enhanced metadata structure
COMMENT ON COLUMN users.metadata IS 'JSONB containing user music data from Spotify, Apple Music, and blended analytics for playlist generation';

-- Create a function to help with music data blending queries
CREATE OR REPLACE FUNCTION get_user_music_stats(user_uuid UUID)
RETURNS TABLE (
  user_id UUID,
  total_spotify_tracks INTEGER,
  total_apple_music_tracks INTEGER,
  total_blended_genres INTEGER,
  has_spotify_data BOOLEAN,
  has_apple_music_data BOOLEAN,
  last_spotify_sync TIMESTAMP WITH TIME ZONE,
  last_apple_music_sync TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    u.id,
    COALESCE((u.metadata->'spotify_data'->'stats'->>'total_top_tracks')::INTEGER, 0) as total_spotify_tracks,
    COALESCE((u.metadata->'apple_music_data'->'stats'->>'total_tracks')::INTEGER, 0) as total_apple_music_tracks,
    COALESCE(jsonb_array_length(u.metadata->'blended_music_data'->'favorite_genres'), 0) as total_blended_genres,
    (u.metadata ? 'spotify_data') as has_spotify_data,
    (u.metadata ? 'apple_music_data') as has_apple_music_data,
    CASE 
      WHEN u.metadata ? 'last_spotify_sync' THEN (u.metadata->>'last_spotify_sync')::TIMESTAMP WITH TIME ZONE
      ELSE NULL
    END as last_spotify_sync,
    CASE 
      WHEN u.metadata ? 'last_apple_music_sync' THEN (u.metadata->>'last_apple_music_sync')::TIMESTAMP WITH TIME ZONE
      ELSE NULL
    END as last_apple_music_sync
  FROM users u
  WHERE u.id = user_uuid;
END;
$$ LANGUAGE plpgsql;

-- Create a function to get blended music preferences for a user
CREATE OR REPLACE FUNCTION get_user_blended_preferences(user_uuid UUID)
RETURNS TABLE (
  favorite_genres TEXT[],
  top_artists TEXT[],
  common_genres TEXT[],
  music_sources TEXT[]
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    CASE 
      WHEN u.metadata->'blended_music_data' ? 'favorite_genres' THEN
        ARRAY(SELECT jsonb_array_elements_text(u.metadata->'blended_music_data'->'favorite_genres'))
      ELSE ARRAY[]::TEXT[]
    END as favorite_genres,
    CASE 
      WHEN u.metadata->'spotify_data'->'stats' ? 'favorite_genres' THEN
        ARRAY(SELECT jsonb_object_keys(u.metadata->'spotify_data'->'stats'->'favorite_genres'))
      ELSE ARRAY[]::TEXT[]
    END as top_artists,
    CASE 
      WHEN u.metadata->'blended_music_data'->'blended_stats' ? 'common_genres' THEN
        ARRAY(SELECT jsonb_array_elements_text(u.metadata->'blended_music_data'->'blended_stats'->'common_genres'))
      ELSE ARRAY[]::TEXT[]
    END as common_genres,
    CASE 
      WHEN u.metadata ? 'spotify_data' AND u.metadata ? 'apple_music_data' THEN ARRAY['spotify', 'apple_music']
      WHEN u.metadata ? 'spotify_data' THEN ARRAY['spotify']
      WHEN u.metadata ? 'apple_music_data' THEN ARRAY['apple_music']
      ELSE ARRAY[]::TEXT[]
    END as music_sources
  FROM users u
  WHERE u.id = user_uuid;
END;
$$ LANGUAGE plpgsql;


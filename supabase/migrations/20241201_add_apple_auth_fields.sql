-- Add Apple Music authentication token and metadata fields to users table
-- This migration adds direct Apple Music auth fields to the users table

-- Add Apple Music authentication token column
ALTER TABLE users ADD COLUMN IF NOT EXISTS apple_auth_token TEXT;

-- Add Apple Music metadata column for storing Apple Music specific data
ALTER TABLE users ADD COLUMN IF NOT EXISTS apple_metadata JSONB DEFAULT '{}';

-- Add index for Apple Music auth token for faster lookups
CREATE INDEX IF NOT EXISTS idx_users_apple_auth_token ON users(apple_auth_token) WHERE apple_auth_token IS NOT NULL;

-- Add index for Apple Music metadata for JSONB queries
CREATE INDEX IF NOT EXISTS idx_users_apple_metadata ON users USING GIN (apple_metadata);

-- Add comment to document the apple_auth_token column
COMMENT ON COLUMN users.apple_auth_token IS 'Apple Music user authentication token for API access';

-- Add comment to document the apple_metadata column structure
COMMENT ON COLUMN users.apple_metadata IS 'JSONB containing Apple Music specific user data: profile info, library stats, sync timestamps, etc.';

-- Example apple_metadata structure:
-- {
--   "profile": {
--     "id": "apple_music_user_id",
--     "handle": "user_handle"
--   },
--   "library_stats": {
--     "total_tracks": 150,
--     "total_playlists": 12,
--     "favorite_genres": {"rock": 25, "pop": 20, "jazz": 15},
--     "top_artists": {"Artist Name": 10, "Another Artist": 8}
--   },
--   "sync_info": {
--     "last_sync": "2024-12-01T12:00:00Z",
--     "sync_status": "completed",
--     "tracks_synced": 150,
--     "playlists_synced": 12
--   },
--   "preferences": {
--     "auto_sync": true,
--     "include_library": true,
--     "include_playlists": true
--   }
-- }

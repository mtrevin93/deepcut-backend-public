-- Migration: Add unique constraint to refresh_tokens.user_id
-- This fixes the upsert operation for Spotify refresh tokens

-- Add unique constraint on user_id to allow upsert operations
ALTER TABLE refresh_tokens ADD CONSTRAINT refresh_tokens_user_id_unique UNIQUE (user_id);

-- Update the schema to ensure only one refresh token per user
-- If there are duplicate entries, this will fail - but that's expected
-- since we want to enforce one refresh token per user

-- Migration: Convert to Supabase Auth integration
-- This migration updates the users table to work with Supabase Auth

-- First, we need to handle existing data if any
-- Create a backup table for existing users
CREATE TABLE IF NOT EXISTS users_backup AS 
SELECT * FROM users;

-- Drop existing constraints and policies
DROP POLICY IF EXISTS "Users can view own profile" ON users;
DROP POLICY IF EXISTS "Users can update own profile" ON users;
DROP POLICY IF EXISTS "Users can insert own profile" ON users;
DROP POLICY IF EXISTS "Users can manage own refresh tokens" ON refresh_tokens;
DROP POLICY IF EXISTS "Users can manage own chats" ON chats;
DROP POLICY IF EXISTS "Users can manage own messages" ON messages;
DROP POLICY IF EXISTS "Users can manage own playlists" ON playlists;

-- Drop the existing users table
DROP TABLE IF EXISTS users CASCADE;

-- Recreate users table with Supabase Auth integration
CREATE TABLE users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  spotify_user_id TEXT UNIQUE,
  display_name TEXT,
  email TEXT,
  country TEXT,
  product TEXT,
  followers_count INTEGER DEFAULT 0,
  spotify_profile_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Recreate indexes
CREATE INDEX idx_users_spotify_user_id ON users(spotify_user_id);

-- Recreate RLS policies for Supabase Auth
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON users
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON users
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Update other table policies to use Supabase Auth
CREATE POLICY "Users can manage own refresh tokens" ON refresh_tokens
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "Users can manage own chats" ON chats
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "Users can manage own messages" ON messages
  FOR ALL USING (
    chat_id IN (
      SELECT id FROM chats WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage own playlists" ON playlists
  FOR ALL USING (user_id = auth.uid());

-- Recreate triggers for updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- If you had existing data in users_backup, you can migrate it here
-- Note: This assumes you want to create Supabase auth users for existing Spotify users
-- You may need to handle this differently based on your requirements

-- Clean up backup table (uncomment when ready)
-- DROP TABLE users_backup;

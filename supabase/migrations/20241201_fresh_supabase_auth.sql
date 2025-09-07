-- Migration: Fresh Supabase Auth setup
-- This migration creates a clean users table with Supabase Auth integration

-- Drop existing users table and recreate with Supabase Auth
DROP TABLE IF EXISTS users CASCADE;

-- Create users table linked to Supabase Auth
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

-- Create indexes
CREATE INDEX idx_users_spotify_user_id ON users(spotify_user_id);

-- Enable RLS
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Users can view own profile" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON users
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON users
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Update other table policies to use Supabase Auth
DROP POLICY IF EXISTS "Users can manage own refresh tokens" ON refresh_tokens;
DROP POLICY IF EXISTS "Users can manage own chats" ON chats;
DROP POLICY IF EXISTS "Users can manage own messages" ON messages;
DROP POLICY IF EXISTS "Users can manage own playlists" ON playlists;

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

-- Create trigger for updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase environment variables');
  console.error('Please set SUPABASE_URL and SUPABASE_ANON_KEY in your .env file');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function getRefreshToken(userId) {
  try {
    console.log(`🔍 Looking for refresh token for user: ${userId}`);
    
    // Get refresh token
    const { data: refreshToken, error } = await supabase
      .from('refresh_tokens')
      .select('*')
      .eq('user_id', userId)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        console.log('❌ No refresh token found for this user');
        console.log('💡 The user may need to connect their Spotify account first');
        return null;
      }
      throw error;
    }

    console.log('✅ Found refresh token!');
    console.log('📋 Refresh Token Details:');
    console.log(`   User ID: ${refreshToken.user_id}`);
    console.log(`   Expires At: ${refreshToken.expires_at}`);
    console.log(`   Created At: ${refreshToken.created_at}`);
    console.log(`   Refresh Token: ${refreshToken.spotify_refresh_token}`);
    
    return refreshToken;
  } catch (error) {
    console.error('❌ Error getting refresh token:', error);
    return null;
  }
}

async function listAllUsers() {
  try {
    console.log('👥 Listing all users in database...');
    
    const { data: users, error } = await supabase
      .from('users')
      .select('id, display_name, email, spotify_user_id')
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    if (!users || users.length === 0) {
      console.log('❌ No users found in database');
      return [];
    }

    console.log(`✅ Found ${users.length} users:`);
    users.forEach((user, index) => {
      console.log(`   ${index + 1}. ${user.display_name || 'No name'} (${user.email || 'No email'})`);
      console.log(`      ID: ${user.id}`);
      console.log(`      Spotify ID: ${user.spotify_user_id || 'Not connected'}`);
      console.log('');
    });

    return users;
  } catch (error) {
    console.error('❌ Error listing users:', error);
    return [];
  }
}

async function main() {
  const userId = process.argv[2];
  
  if (!userId) {
    console.log('🔍 No user ID provided, listing all users...');
    const users = await listAllUsers();
    
    if (users.length > 0) {
      console.log('💡 To get a refresh token for a specific user, run:');
      console.log(`   node get-refresh-token.js <user-id>`);
      console.log(`   Example: node get-refresh-token.js ${users[0].id}`);
    }
    return;
  }

  const refreshToken = await getRefreshToken(userId);
  
  if (refreshToken) {
    console.log('');
    console.log('🎵 You can now use this refresh token to get a fresh access token!');
    console.log('💡 Use the /auth/spotify/refresh-access-token endpoint with this user ID');
  }
}

main().catch(console.error);

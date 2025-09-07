-- Enable Row Level Security for refresh_tokens table
ALTER TABLE refresh_tokens ENABLE ROW LEVEL SECURITY;

-- Create policy to allow users to manage their own refresh tokens
CREATE POLICY "Users can manage own refresh tokens" ON refresh_tokens
  FOR ALL USING (user_id = auth.uid());

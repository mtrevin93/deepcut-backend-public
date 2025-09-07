# DeepCuts - AI Music Discovery App

A full-stack music discovery application that creates personalized playlists using AI and Spotify integration.

## 🚀 Deployment to Vercel

This app is configured to deploy automatically to Vercel as a single Express.js application that serves both the API and frontend.

### Quick Deploy

1. **Connect to Vercel:**

   - Push your code to GitHub
   - Connect your repository to Vercel
   - Vercel will automatically detect this as a Node.js app

2. **Set Environment Variables:**
   In your Vercel project dashboard, add these environment variables:

   ```
   SUPABASE_URL=https://your-project-id.supabase.co
   SUPABASE_ANON_KEY=your_supabase_anon_key
   SPOTIFY_CLIENT_ID=your_spotify_client_id
   SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
   OPENAI_API_KEY=your_openai_api_key
   ```

3. **Deploy:**
   - Vercel will automatically build and deploy on every push
   - The Express server handles everything: API routes, frontend building, and static file serving

### How It Works

- **Single Express App:** Everything runs through `server.ts`
- **Build-Time Frontend:** Vercel builds the frontend during deployment using `npm run frontend:build`
- **API Routes:** `/api/*`, `/auth/*`, `/chat/*`, `/playlist/*` serve the backend API
- **Frontend:** All other routes serve the React app with client-side routing from the `public/` directory
- **Spotify OAuth:** Callback handling works seamlessly in production

### Local Development

```bash
# Install dependencies
npm install

# Start backend server
npm run dev

# In another terminal, start frontend dev server
npm run frontend:dev
```

The backend runs on `http://localhost:3000` and frontend on `http://localhost:3001` with proxy configuration.

### Environment Variables

The app requires these environment variables:

- `SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_ANON_KEY` - Your Supabase anonymous key
- `SPOTIFY_CLIENT_ID` - Your Spotify app client ID
- `SPOTIFY_CLIENT_SECRET` - Your Spotify app client secret
- `OPENAI_API_KEY` - Your OpenAI API key

### Features

- 🎵 AI-powered playlist generation
- 🔍 Music discovery with deep cuts and hidden gems
- 🎧 Spotify integration for playlist creation
- 💬 Chat-based interface for music requests
- 🎨 AI-generated playlist cover art
- 📱 Responsive web interface

That's it! Vercel handles the rest automatically. 🎉

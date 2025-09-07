import {
  SpotifyTrack,
  SpotifyArtist,
  SpotifyPlaylist,
  SpotifyDevice,
  SpotifyPlaybackState,
} from "./types.js";

export function formatDuration(durationMs: number): string {
  const minutes = Math.floor(durationMs / 60000);
  const seconds = Math.floor((durationMs % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function formatTrack(track: SpotifyTrack) {
  return {
    name: track.name,
    artist: track.artists.map((a) => a.name).join(", "),
    album: track.album.name,
    duration: formatDuration(track.duration_ms),
    popularity: track.popularity,
    preview_url: track.preview_url,
    spotify_url: track.external_urls.spotify,
    id: track.id,
  };
}

export function formatArtist(artist: SpotifyArtist) {
  return {
    name: artist.name,
    genres: artist.genres,
    popularity: artist.popularity,
    followers: artist.followers.total,
    spotify_url: artist.external_urls.spotify,
    id: artist.id,
  };
}

export function formatPlaylist(playlist: SpotifyPlaylist) {
  return {
    name: playlist.name,
    description: playlist.description,
    tracks_total: playlist.tracks.total,
    public: playlist.public,
    collaborative: playlist.collaborative,
    spotify_url: playlist.external_urls.spotify,
    id: playlist.id,
  };
}

export function formatDevice(device: SpotifyDevice) {
  return {
    name: device.name,
    type: device.type,
    is_active: device.is_active,
    volume: device.volume_percent,
  };
}

export function formatPlaybackState(playback: SpotifyPlaybackState) {
  return {
    is_playing: playback.is_playing,
    track: playback.item
      ? {
          name: playback.item.name,
          artist: playback.item.artists.map((a) => a.name).join(", "),
          album: playback.item.album.name,
          duration: formatDuration(playback.item.duration_ms),
        }
      : null,
    device: {
      name: playback.device.name,
      type: playback.device.type,
      volume: playback.device.volume_percent,
    },
    progress: formatDuration(playback.progress_ms),
  };
}

export function formatUserProfile(profile: any) {
  return {
    display_name: profile.display_name,
    followers: profile.followers.total,
    country: profile.country,
    subscription: profile.product,
    spotify_url: profile.external_urls.spotify,
  };
}

export function formatSavedTrack(item: {
  track: SpotifyTrack;
  added_at: string;
}) {
  return {
    name: item.track.name,
    artist: item.track.artists.map((a) => a.name).join(", "),
    album: item.track.album.name,
    added_at: item.added_at,
    duration: formatDuration(item.track.duration_ms),
    spotify_url: item.track.external_urls.spotify,
  };
}

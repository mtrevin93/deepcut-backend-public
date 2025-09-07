declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady: () => void;
    Spotify: {
      Player: new (options: {
        name: string;
        getOAuthToken: (callback: (token: string) => void) => void;
        volume: number;
      }) => {
        addListener: (event: string, callback: (data: any) => void) => void;
        connect: () => void;
        previousTrack: () => void;
        togglePlay: () => void;
        nextTrack: () => void;
        getCurrentState: () => Promise<any>;
      };
    };
  }
}

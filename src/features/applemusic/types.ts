// Apple Music API Types
// Based on Apple Music API documentation: https://developer.apple.com/documentation/applemusicapi/

export interface AppleMusicCredentials {
  teamId: string;
  keyId: string;
  privateKey: string; // The private key content from the .p8 file
}

export interface AppleMusicTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface AppleMusicArtwork {
  width: number;
  height: number;
  url: string;
  bgColor?: string;
  textColor1?: string;
  textColor2?: string;
  textColor3?: string;
  textColor4?: string;
}

export interface AppleMusicArtist {
  id: string;
  type: "artists";
  href: string;
  attributes: {
    name: string;
    genreNames: string[];
    url?: string;
  };
  relationships?: {
    albums?: {
      href: string;
      data: AppleMusicAlbum[];
    };
  };
}

export interface AppleMusicAlbum {
  id: string;
  type: "albums";
  href: string;
  attributes: {
    name: string;
    artistName: string;
    artwork?: AppleMusicArtwork;
    releaseDate: string;
    genreNames: string[];
    trackCount: number;
    url?: string;
  };
  relationships?: {
    artists?: {
      href: string;
      data: AppleMusicArtist[];
    };
    tracks?: {
      href: string;
      data: AppleMusicSong[];
    };
  };
}

export interface AppleMusicSong {
  id: string;
  type: "songs";
  href: string;
  attributes: {
    name: string;
    artistName: string;
    albumName: string;
    durationInMillis: number;
    genreNames: string[];
    releaseDate: string;
    artwork?: AppleMusicArtwork;
    url?: string;
    previews?: Array<{
      url: string;
    }>;
    playParams?: {
      id: string;
      kind: string;
    };
    contentRating?: string;
    isrc?: string;
  };
  relationships?: {
    artists?: {
      href: string;
      data: AppleMusicArtist[];
    };
    albums?: {
      href: string;
      data: AppleMusicAlbum[];
    };
  };
}

export interface AppleMusicPlaylist {
  id: string;
  type: "playlists";
  href: string;
  attributes: {
    name: string;
    description?: {
      standard: string;
      short?: string;
    };
    artwork?: AppleMusicArtwork;
    playlistType: string;
    url?: string;
    trackCount: number;
    curatorName?: string;
    lastModifiedDate?: string;
  };
  relationships?: {
    tracks?: {
      href: string;
      data: AppleMusicSong[];
    };
    curator?: {
      href: string;
      data: any[];
    };
  };
}

export interface AppleMusicSearchResults {
  results: {
    songs?: {
      href: string;
      next?: string;
      data: AppleMusicSong[];
    };
    artists?: {
      href: string;
      next?: string;
      data: AppleMusicArtist[];
    };
    albums?: {
      href: string;
      next?: string;
      data: AppleMusicAlbum[];
    };
    playlists?: {
      href: string;
      next?: string;
      data: AppleMusicPlaylist[];
    };
  };
}

export interface AppleMusicUserProfile {
  id: string;
  type: "users";
  href: string;
  attributes: {
    handle?: string;
  };
}

export interface AppleMusicLibraryPlaylist {
  id: string;
  type: "library-playlists";
  href: string;
  attributes: {
    name: string;
    description?: {
      standard: string;
    };
    artwork?: AppleMusicArtwork;
    canEdit: boolean;
    trackCount: number;
    dateAdded: string;
  };
  relationships?: {
    tracks?: {
      href: string;
      data: AppleMusicSong[];
    };
  };
}

export interface AppleMusicLibraryAlbum {
  id: string;
  type: "library-albums";
  href: string;
  attributes: {
    name: string;
    artistName: string;
    artwork?: AppleMusicArtwork;
    trackCount: number;
    genreNames: string[];
    dateAdded: string;
  };
  relationships?: {
    artists?: {
      href: string;
      data: AppleMusicArtist[];
    };
    tracks?: {
      href: string;
      data: AppleMusicSong[];
    };
  };
}

export interface AppleMusicLibrarySong {
  id: string;
  type: "library-songs";
  href: string;
  attributes: {
    name: string;
    artistName: string;
    albumName: string;
    durationInMillis: number;
    genreNames: string[];
    artwork?: AppleMusicArtwork;
    playParams?: {
      id: string;
      kind: string;
      catalogId?: string;
    };
    contentRating?: string;
  };
  relationships?: {
    artists?: {
      href: string;
      data: AppleMusicArtist[];
    };
    albums?: {
      href: string;
      data: AppleMusicAlbum[];
    };
    catalog?: {
      href: string;
      data: AppleMusicSong[];
    };
  };
}

export interface AppleMusicGenre {
  id: string;
  type: "genres";
  href: string;
  attributes: {
    name: string;
    parentId?: string;
    parentName?: string;
  };
}

export interface AppleMusicChart {
  chart: string;
  name: string;
  orderId: string;
  href: string;
  next?: string;
  data: AppleMusicSong[] | AppleMusicAlbum[] | AppleMusicPlaylist[];
}

export interface AppleMusicRecommendation {
  id: string;
  type: "personal-recommendation";
  href: string;
  attributes: {
    resourceTypes: string[];
    title: {
      stringForDisplay: string;
    };
    reason: {
      stringForDisplay: string;
    };
    nextUpdateDate: string;
    kind: string;
    isGroupRecommendation: boolean;
  };
  relationships: {
    contents: {
      href: string;
      data: (AppleMusicSong | AppleMusicAlbum | AppleMusicPlaylist)[];
    };
  };
}

// Error types
export interface AppleMusicError {
  id: string;
  about?: string;
  status: string;
  code: string;
  title: string;
  detail: string;
  source?: {
    parameter?: string;
    pointer?: string;
  };
  meta?: Record<string, any>;
}

export interface AppleMusicErrorResponse {
  errors: AppleMusicError[];
}

// Request/Response wrapper types
export interface AppleMusicResponse<T> {
  data: T[];
  href?: string;
  next?: string;
  meta?: {
    total?: number;
  };
}

export interface AppleMusicSingleResponse<T> {
  data: T[];
}

// Utility types for API parameters
export interface AppleMusicSearchParams {
  term: string;
  limit?: number;
  offset?: number;
  types?: string; // comma-separated list: songs,artists,albums,playlists
  l?: string; // language tag
  with?: string; // additional relationships to include
}

export interface AppleMusicCatalogParams {
  ids?: string; // comma-separated list of IDs
  limit?: number;
  offset?: number;
  include?: string; // comma-separated list of relationships
  l?: string; // language tag
}

export interface AppleMusicLibraryParams {
  limit?: number;
  offset?: number;
  include?: string; // comma-separated list of relationships
}


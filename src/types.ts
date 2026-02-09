export interface TrackMetadata {
    artist: string;
    title: string;
    album?: string;
    cover?: string; // Data URL or Blob URL
}

export interface TrackAnalysis {
    bpm: number;
    offset: number; // Time of first beat in seconds
    firstBarStartTime: number;
    lastBarEndTime: number;
    last16BarsStartTime: number;
    last8BarsStartTime: number; // NEW: 8-bar transition point
    duration: number;
}

export interface Track {
    id: string;
    file: File;
    url: string; // Blob URL
    metadata: TrackMetadata;
    analysis?: TrackAnalysis;
    status: 'loading' | 'analyzing' | 'ready' | 'error';
}

export interface DJStateInterface {
    tracks: Track[];
    currentTrackId: string | null;
    nextTrackId: string | null;
    isPlaying: boolean;

    // Actions
    addTracks: (files: File[]) => void;
    updateTrack: (id: string, updates: Partial<Track>) => void;
    removeTrack: (id: string) => void;
    setPlaying: (playing: boolean) => void;
    playNext: () => void;
    sortPlaylist: () => void;
}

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
    lastBarStartTime: number;
    lastBarEndTime: number;
    last16BarsStartTime: number; // 16-bar transition point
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
    masterVolume: number;

    // Actions
    addTracks: (files: File[]) => void;
    updateTrack: (id: string, updates: Partial<Track>) => void;
    removeTrack: (id: string) => void;
    setPlaying: (playing: boolean) => void;
    setMasterVolume: (volume: number) => void;
    playNext: () => void;
    sortPlaylist: () => void;
}

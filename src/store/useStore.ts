import { create } from 'zustand';
import type { DJStateInterface, Track } from '../types';
import { v4 as uuidv4 } from 'uuid';

export const useStore = create<DJStateInterface>((set, get) => ({
    tracks: [],
    currentTrackId: null,
    nextTrackId: null,
    isPlaying: false,
    masterVolume: 1.0, // Start at 100% volume

    addTracks: (files: File[]) => {
        const newTracks: Track[] = files.map((file) => ({
            id: uuidv4(),
            file,
            url: URL.createObjectURL(file),
            metadata: {
                artist: 'Unknown Artist',
                title: file.name.replace(/\.[^/.]+$/, ''), // Default to filename
            },
            status: 'loading',
        }));

        set((state) => ({
            tracks: [...state.tracks, ...newTracks],
        }));
    },

    updateTrack: (id, updates) => {
        set((state) => ({
            tracks: state.tracks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
        }));
    },

    removeTrack: (id) => {
        set((state) => ({
            tracks: state.tracks.filter((t) => t.id !== id),
        }));
    },

    setPlaying: (playing) => set({ isPlaying: playing }),

    setMasterVolume: (volume: number) => set({ masterVolume: volume }),

    playNext: () => {
        // Logic to move next -> current is handled essentially by re-evaluating the queue
        // For now, simpler implementation:
        const { tracks, currentTrackId } = get();
        if (!currentTrackId) return;

        // Find current index
        const currentIndex = tracks.findIndex(t => t.id === currentTrackId);
        if (currentIndex < tracks.length - 1) {
            set({
                currentTrackId: tracks[currentIndex + 1].id,
                nextTrackId: tracks[currentIndex + 2]?.id || null
            });
        }
    },

    sortPlaylist: () => {
        set((state) => {
            const sorted = [...state.tracks].sort((a, b) => {
                const bpmA = a.analysis?.bpm || 0;
                const bpmB = b.analysis?.bpm || 0;
                return bpmA - bpmB;
            });

            return {
                tracks: sorted,
                // Reset current/next pointers if not playing? 
                // For now, let's keep it simple: if playing, maybe don't sort? 
                // The requirement says "sort all songs by BPM" then "play first song".
                // We'll assume sorting happens before playback starts mainly.
                currentTrackId: sorted.length > 0 ? sorted[0].id : null,
                nextTrackId: sorted.length > 1 ? sorted[1].id : null,
            };
        });
    },
}));

import { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { MetadataExtractor } from '../audio/MetadataExtractor';
import { BeatDetector } from '../audio/BeatDetector';
import { djEngine } from '../audio/DJEngine';
import * as Tone from 'tone';

export function TrackProcessor() {
    const tracks = useStore((state) => state.tracks);
    const updateTrack = useStore((state) => state.updateTrack);
    const sortPlaylist = useStore((state) => state.sortPlaylist);
    const setPlaying = useStore((state) => state.setPlaying);
    const isPlaying = useStore((state) => state.isPlaying);
    const processingRef = useRef<Set<string>>(new Set());
    const hasAutoPlayedRef = useRef(false);

    useEffect(() => {
        const processTracks = async () => {
            // Find tracks that need processing
            const loadingTracks = tracks.filter((t) => t.status === 'loading' && !processingRef.current.has(t.id));

            // Process sequentially to allow UI updates and prioritize first track
            for (const track of loadingTracks) {
                // Mark as processing
                processingRef.current.add(track.id);

                try {
                    // 1. Extract Metadata (ID3 tags)
                    const { metadata } = await MetadataExtractor.extract(track.file);

                    // Update metadata
                    updateTrack(track.id, {
                        metadata,
                        status: 'analyzing'
                    });

                    // 2. Analyze Audio (BPM)
                    const arrayBuffer = await track.file.arrayBuffer();

                    // Decode audio
                    const audioBuffer = await Tone.context.decodeAudioData(arrayBuffer);

                    const analysis = await BeatDetector.analyzeFull(audioBuffer);

                    updateTrack(track.id, {
                        analysis: { ...analysis, duration: audioBuffer.duration },
                        status: 'ready'
                    });
                } catch (error) {
                    console.error(`Error processing track ${track.file.name}`, error);
                    updateTrack(track.id, { status: 'error' });
                } finally {
                    processingRef.current.delete(track.id);
                }

                // Small delay to yield to main thread if needed (though await does this)
                await new Promise(r => setTimeout(r, 100));
            }

            // Check if all tracks are ready and autoplay if needed
            const allReady = tracks.length > 0 && tracks.every(t => t.status === 'ready' || t.status === 'error');
            const hasReadyTracks = tracks.some(t => t.status === 'ready');

            if (allReady && hasReadyTracks && !isPlaying && !hasAutoPlayedRef.current) {
                hasAutoPlayedRef.current = true;

                // Sort by BPM
                sortPlaylist();

                // Wait a bit for sort to complete
                setTimeout(async () => {
                    // Start playback
                    await Tone.start();
                    djEngine.play();
                    setPlaying(true);
                    console.log('[TrackProcessor] Auto-playing first track after analysis complete');
                }, 500);
            }
        };

        processTracks();
    }, [tracks, updateTrack, sortPlaylist, setPlaying, isPlaying]);

    return null;
}

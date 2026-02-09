import { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { MetadataExtractor } from '../audio/MetadataExtractor';
import { BeatDetector } from '../audio/BeatDetector';
import * as Tone from 'tone';

export function TrackProcessor() {
    const tracks = useStore((state) => state.tracks);
    const updateTrack = useStore((state) => state.updateTrack);
    const processingRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        const processTracks = async () => {
            // Find tracks that need processing
            const loadingTracks = tracks.filter((t) => t.status === 'loading' && !processingRef.current.has(t.id));

            // Process sequentially to allow UI updates and prioritize first track
            for (const track of loadingTracks) {
                // Mark as processing
                processingRef.current.add(track.id);

                try {
                    // 1. Extract Metadata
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
        };

        processTracks();
    }, [tracks, updateTrack]);

    return null;
}

import { analyze } from 'web-audio-beat-detector';

export class BeatDetector {
    /**
     * Analyzes the audio buffer to find BPM and bar positions.
     * "Techno usually has a 4 to the floor kick".
     */
    static async analyzeFull(buffer: AudioBuffer) {
        // 1. Detect BPM
        const bpm = await analyze(buffer);

        // 2. Detect first beat (offset)
        const offset = this.detectFirstBeat(buffer, bpm);

        // 3. Calculate bar positions
        // 1 bar = 4 beats. 
        // Bar duration = 60/BPM * 4
        const beatDuration = 60 / bpm;
        const barDuration = beatDuration * 4;

        // First 16 bars start at offset.
        // Last 16 bars start at End - (16 * barDuration).

        // Total duration
        const duration = buffer.duration;

        // Last significant beat time?
        const totalBars = Math.floor((duration - offset) / barDuration);

        // Last 16 bars start index
        const last16BarsStartIndex = Math.max(0, totalBars - 16);

        // Calculate key timing points
        const firstBarStartTime = offset + barDuration; // Skip first bar
        const lastBarStartIndex = totalBars - 1;
        const lastBarStartTime = offset + (lastBarStartIndex * barDuration);
        const lastBarEndTime = offset + (totalBars * barDuration);

        // Calculate 16-bar transition point (last 16 bars)
        const last16BarsStartTime = offset + (last16BarsStartIndex * barDuration);

        console.log(`[BeatDetector] Detected ${totalBars} bars at ${bpm} BPM`);
        console.log(`[BeatDetector] First bar: ${firstBarStartTime}s, Last 16 bars start: ${last16BarsStartTime}s, End: ${lastBarEndTime}s`);

        return {
            bpm,
            offset,
            firstBarStartTime,
            lastBarStartTime,
            lastBarEndTime,
            last16BarsStartTime,  // Changed from 8 to 16 bars
            duration
        };
    }

    /**
     * Simple energy-based onset detection to find the first kick.
     * Techno kicks are low frequency and high energy.
     */
    private static detectFirstBeat(buffer: AudioBuffer, bpm: number): number {
        const data = buffer.getChannelData(0);
        const sampleRate = buffer.sampleRate;

        // We scan the first 10 seconds max
        const scanLength = Math.min(data.length, sampleRate * 10);
        const threshold = 0.5; // Normalized amplitude threshold

        for (let i = 0; i < scanLength; i++) {
            // Simple peak check
            if (Math.abs(data[i]) > threshold) {
                // Return time in seconds
                return i / sampleRate;
            }
        }

        return 0; // Fallback to 0 if no beat found
    }
}

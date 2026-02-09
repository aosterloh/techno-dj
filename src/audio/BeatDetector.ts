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

        // Last 8 bars start index (NEW: for 8-bar transitions)
        const last8BarsStartIndex = Math.max(0, totalBars - 8);

        // Duration of track effectively ends at the last bar end
        const lastBarEndTime = offset + (totalBars * barDuration);

        // Start detection of last 16 bars
        const last16BarsStartTime = offset + (last16BarsStartIndex * barDuration);

        // Start detection of last 8 bars (NEW)
        const last8BarsStartTime = offset + (last8BarsStartIndex * barDuration);

        const firstBarStartTime = offset;

        return {
            bpm,
            offset,
            firstBarStartTime,
            lastBarEndTime,
            last16BarsStartTime, // Keep for compatibility
            last8BarsStartTime,  // NEW: 8-bar transition point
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

import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { djEngine } from '../audio/DJEngine';

export function WaveformDisplay() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isPlaying = useStore((state) => state.isPlaying);
    const currentTrackId = useStore((state) => state.currentTrackId);
    const tracks = useStore((state) => state.tracks);
    const [isFastForwarding, setIsFastForwarding] = useState(false);

    // Handle mouse down for fast-forward
    const handleMouseDown = () => {
        if (!isPlaying) return;
        setIsFastForwarding(true);
        djEngine.setPlaybackRate(10); // 10x speed
    };

    // Handle mouse up to stop fast-forward
    const handleMouseUp = () => {
        if (!isPlaying) return;
        setIsFastForwarding(false);
        djEngine.setPlaybackRate(1); // Normal speed
    };

    useEffect(() => {
        if (!isPlaying) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let animationFrame: number;

        const render = () => {
            const width = canvas.width;
            const height = canvas.height;

            // Clear canvas
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, width, height);

            // Get current track and next track
            const currentIndex = tracks.findIndex(t => t.id === currentTrackId);
            const currentTrack = tracks[currentIndex];
            const nextTrack = tracks[currentIndex + 1];

            if (!currentTrack?.analysis) {
                animationFrame = requestAnimationFrame(render);
                return;
            }

            const progress = djEngine.getCurrentTrackProgress();
            const transitionProgress = djEngine.getTransitionProgress();
            const isInTransition = transitionProgress > 0;

            // Calculate timing
            const { bpm, firstBarStartTime, lastBarEndTime, last16BarsStartTime } = currentTrack.analysis;
            const trackDuration = lastBarEndTime - firstBarStartTime;
            const barDuration = 60 / bpm * 4; // 4 beats per bar
            const totalBars = Math.floor(trackDuration / barDuration);

            // Current playback position in seconds (relative to track start)
            const currentTime = progress * trackDuration;

            // Track A (bottom) - Current playing track
            const trackAY = height * 0.6;
            const trackHeight = height * 0.35;
            drawDeck(ctx, 'A', currentTrack, 0, trackAY, width, trackHeight, currentTime, barDuration, totalBars, isInTransition, false);

            // Track B (top) - Next track (waiting or transitioning)
            if (nextTrack?.analysis) {
                const trackBY = height * 0.05;

                if (isInTransition) {
                    // During transition: both tracks scroll together
                    const nextTrackTime = transitionProgress * (nextTrack.analysis.last16BarsStartTime - nextTrack.analysis.firstBarStartTime);
                    const nextBarDuration = 60 / nextTrack.analysis.bpm * 4;
                    const nextTotalBars = Math.floor((nextTrack.analysis.lastBarEndTime - nextTrack.analysis.firstBarStartTime) / nextBarDuration);
                    drawDeck(ctx, 'B', nextTrack, 0, trackBY, width, trackHeight, nextTrackTime, nextBarDuration, nextTotalBars, true, false);
                } else {
                    // Waiting: show first 16 bars centered, waveform extends to the right
                    const nextBarDuration = 60 / nextTrack.analysis.bpm * 4;
                    const nextTotalBars = Math.floor((nextTrack.analysis.lastBarEndTime - nextTrack.analysis.firstBarStartTime) / nextBarDuration);
                    drawDeck(ctx, 'B', nextTrack, 0, trackBY, width, trackHeight, 0, nextBarDuration, nextTotalBars, false, true);
                }
            }

            animationFrame = requestAnimationFrame(render);
        };

        render();

        return () => {
            if (animationFrame) cancelAnimationFrame(animationFrame);
        };
    }, [isPlaying, currentTrackId, tracks]);

    // Draw a single deck (Track A or B)
    const drawDeck = (
        ctx: CanvasRenderingContext2D,
        deckLabel: string,
        track: any,
        x: number,
        y: number,
        width: number,
        height: number,
        currentTime: number,
        barDuration: number,
        totalBars: number,
        isInTransition: boolean,
        isWaiting: boolean
    ) => {
        const centerX = width / 2;
        const barsToShow = 16; // Show 16 bars total
        const pixelsPerSecond = width / (barsToShow * barDuration);

        // Background
        ctx.fillStyle = deckLabel === 'A' ? '#1a1a1a' : '#1a1a2a';
        ctx.fillRect(x, y, width, height);

        // Deck label
        ctx.fillStyle = deckLabel === 'A' ? '#ff6b35' : '#00d9ff';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(`DECK ${deckLabel}`, x + 10, y + 20);

        // Track info
        ctx.font = '12px monospace';
        ctx.fillText(`${track.metadata.artist} - ${track.metadata.title}`, x + 100, y + 20);
        ctx.fillText(`${Math.round(track.analysis.bpm)} BPM`, x + width - 100, y + 20);

        // Waveform area
        const waveY = y + 30;
        const waveHeight = height - 35;

        if (isWaiting) {
            // Waiting mode: show first 16 bars at center, waveform extends right
            const barsToShowOnRight = 16;
            const startBar = 0;
            const endBar = barsToShowOnRight;

            // Draw waveform from center to right
            for (let bar = startBar; bar < endBar && bar < totalBars; bar++) {
                const barX = centerX + (bar * barDuration * pixelsPerSecond);

                // Determine if this bar is in the transition zone (first 16 bars for waiting track)
                const isInTransitionZone = bar < 16;

                // Draw bar marker (white line)
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(barX, waveY);
                ctx.lineTo(barX, waveY + waveHeight);
                ctx.stroke();

                // Draw waveform for this bar with transition zone color
                drawBarWaveform(ctx, barX, waveY, barDuration * pixelsPerSecond, waveHeight, bar, deckLabel, isInTransitionZone);
            }

            // Draw playhead at center (waiting position)
            ctx.strokeStyle = '#00ff00';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(centerX, waveY);
            ctx.lineTo(centerX, waveY + waveHeight);
            ctx.stroke();

        } else {
            // Playing/transitioning mode: waveform scrolls, playhead at center
            const currentBar = Math.floor(currentTime / barDuration);
            const startBar = Math.max(0, currentBar - 8);
            const endBar = Math.min(totalBars, currentBar + 8);

            // Calculate transition zone (last 16 bars)
            const transitionStartBar = totalBars - 16;

            // Draw waveform bars
            for (let bar = startBar; bar < endBar; bar++) {
                const barStartTime = bar * barDuration;
                const barX = centerX + ((barStartTime - currentTime) * pixelsPerSecond);

                // Determine if this bar is in the transition zone
                const isInTransitionZone = bar >= transitionStartBar;

                // Draw bar marker (white line)
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(barX, waveY);
                ctx.lineTo(barX, waveY + waveHeight);
                ctx.stroke();

                // Bar number
                ctx.fillStyle = '#666666';
                ctx.font = '10px monospace';
                ctx.fillText(`${bar + 1}`, barX + 5, waveY + 12);

                // Draw waveform for this bar with transition zone color
                drawBarWaveform(ctx, barX, waveY, barDuration * pixelsPerSecond, waveHeight, bar, deckLabel, isInTransitionZone);
            }

            // Highlight transition zone overlay (last 16 bars)
            if (isInTransition) {
                const transitionStartTime = track.analysis.last16BarsStartTime - track.analysis.firstBarStartTime;
                const transitionX = centerX + ((transitionStartTime - currentTime) * pixelsPerSecond);
                const transitionWidth = 16 * barDuration * pixelsPerSecond;

                ctx.fillStyle = deckLabel === 'A' ? 'rgba(255, 107, 53, 0.15)' : 'rgba(0, 217, 255, 0.15)';
                ctx.fillRect(transitionX, waveY, transitionWidth, waveHeight);
            }

            // Draw playhead at center (current position)
            ctx.strokeStyle = '#ff0000';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(centerX, waveY);
            ctx.lineTo(centerX, waveY + waveHeight);
            ctx.stroke();
        }
    };

    // Draw waveform for a single bar
    const drawBarWaveform = (
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        width: number,
        height: number,
        barIndex: number,
        deckLabel: string,
        isInTransitionZone: boolean
    ) => {
        const centerY = y + height / 2;
        const beatsPerBar = 4;
        const beatWidth = width / beatsPerBar;

        // Choose color based on transition zone
        let baseColor: string;
        if (isInTransitionZone) {
            // Transition zone colors - more vibrant
            baseColor = deckLabel === 'A' ? '#ff8c42' : '#00ffff'; // Brighter orange/cyan
        } else {
            // Normal colors
            baseColor = deckLabel === 'A' ? '#ff6b35' : '#00d9ff';
        }

        // Generate pseudo-waveform based on bar index
        for (let beat = 0; beat < beatsPerBar; beat++) {
            const beatX = x + (beat * beatWidth);
            const samplesPerBeat = 20;

            for (let i = 0; i < samplesPerBeat; i++) {
                const sampleX = beatX + (i / samplesPerBeat) * beatWidth;

                // Pseudo-random amplitude based on position
                const seed = barIndex * 100 + beat * 10 + i;
                const amplitude = (Math.sin(seed * 0.5) * 0.5 + 0.5) * 0.8;
                const kickBoost = (beat === 0 || beat === 2) ? 1.2 : 1.0; // Emphasize kick drums
                const finalAmp = amplitude * kickBoost;

                const barHeight = finalAmp * height * 0.4;

                // Draw waveform bar
                ctx.fillStyle = baseColor;
                ctx.globalAlpha = isInTransitionZone ? 0.9 : 0.7; // Brighter in transition zone
                ctx.fillRect(
                    sampleX,
                    centerY - barHeight / 2,
                    Math.max(1, beatWidth / samplesPerBeat - 1),
                    barHeight
                );
            }
        }

        ctx.globalAlpha = 1.0;

        // Draw beat markers (4 beats per bar)
        for (let beat = 0; beat < beatsPerBar; beat++) {
            const beatX = x + (beat * beatWidth);
            ctx.strokeStyle = beat === 0 ? '#ffffff' : '#444444';
            ctx.lineWidth = beat === 0 ? 2 : 1;
            ctx.beginPath();
            ctx.moveTo(beatX, y);
            ctx.lineTo(beatX, y + height);
            ctx.stroke();
        }
    };

    return (
        <div className="fixed bottom-0 left-0 right-0 h-96 z-10">
            <canvas
                ref={canvasRef}
                width={1920}
                height={384}
                className="w-full h-full cursor-pointer"
                style={{ imageRendering: 'auto' }}
                onMouseDown={handleMouseDown}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
            />
            {isFastForwarding && (
                <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-red-600 text-white px-4 py-2 rounded-lg font-bold">
                    ⏩ FAST FORWARD 10X
                </div>
            )}
        </div>
    );
}

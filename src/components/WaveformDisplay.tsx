import { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { djEngine } from '../audio/DJEngine';

export function WaveformDisplay() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isPlaying = useStore((state) => state.isPlaying);
    const currentTrackId = useStore((state) => state.currentTrackId);
    const nextTrackId = useStore((state) => state.nextTrackId);
    const tracks = useStore((state) => state.tracks);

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
            ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
            ctx.fillRect(0, 0, width, height);

            // Get current track and progress
            const currentTrack = tracks.find(t => t.id === currentTrackId);
            const nextTrack = tracks.find(t => t.id === nextTrackId);
            const progress = djEngine.getCurrentTrackProgress();
            const transitionProgress = djEngine.getTransitionProgress();

            // Calculate if we're in transition
            let isInTransition = false;
            let transitionStart = 1.0;

            if (currentTrack?.analysis) {
                const trackDuration = currentTrack.analysis.lastBarEndTime - currentTrack.analysis.firstBarStartTime;
                transitionStart = (currentTrack.analysis.last8BarsStartTime - currentTrack.analysis.firstBarStartTime) / trackDuration;
                isInTransition = progress >= transitionStart;
            }

            // Draw current track waveform area
            const currentY = height * 0.55;
            const waveHeight = height * 0.2;

            // Current track background
            if (isInTransition) {
                // Transition zone shading (orange/red)
                const gradient = ctx.createLinearGradient(0, currentY, 0, currentY + waveHeight);
                gradient.addColorStop(0, 'rgba(255, 107, 53, 0.3)');
                gradient.addColorStop(1, 'rgba(255, 68, 0, 0.2)');
                ctx.fillStyle = gradient;
                ctx.fillRect(0, currentY, width, waveHeight);
            }

            // Draw current track label
            ctx.fillStyle = '#ff6b35';
            ctx.font = '12px monospace';
            ctx.fillText(currentTrack ? `${currentTrack.metadata.artist} - ${currentTrack.metadata.title}` : 'No track', 10, currentY - 5);

            // Draw simple waveform bars for current track
            drawSimpleWaveform(ctx, 0, currentY, width, waveHeight, progress, '#ff6b35', transitionProgress);

            // Draw next track waveform if in transition
            if (isInTransition && nextTrack) {
                const nextY = height * 0.3;

                // Next track background (cyan/blue)
                const gradient = ctx.createLinearGradient(0, nextY, 0, nextY + waveHeight);
                gradient.addColorStop(0, 'rgba(0, 217, 255, 0.3)');
                gradient.addColorStop(1, 'rgba(0, 150, 255, 0.2)');
                ctx.fillStyle = gradient;
                ctx.fillRect(0, nextY, width, waveHeight);

                // Draw next track label
                ctx.fillStyle = '#00d9ff';
                ctx.font = '12px monospace';
                ctx.fillText(`${nextTrack.metadata.artist} - ${nextTrack.metadata.title}`, 10, nextY - 5);

                // Draw simple waveform for next track
                drawSimpleWaveform(ctx, 0, nextY, width, waveHeight, transitionProgress * 0.2, '#00d9ff', transitionProgress);
            }

            // Draw playhead (center line)
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(width / 2, 0);
            ctx.lineTo(width / 2, height);
            ctx.stroke();

            // Draw transition progress indicator
            if (isInTransition) {
                ctx.fillStyle = '#ffffff';
                ctx.font = '14px monospace';
                ctx.fillText(`Transition: ${Math.round(transitionProgress * 100)}%`, width - 150, 20);
            }

            animationFrame = requestAnimationFrame(render);
        };

        render();

        return () => {
            if (animationFrame) cancelAnimationFrame(animationFrame);
        };
    }, [isPlaying, currentTrackId, nextTrackId, tracks]);

    // Helper function to draw simple waveform
    const drawSimpleWaveform = (
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        width: number,
        height: number,
        progress: number,
        color: string,
        intensity: number
    ) => {
        const barCount = 100;
        const barWidth = width / barCount;
        const centerY = y + height / 2;

        for (let i = 0; i < barCount; i++) {
            // Create pseudo-random waveform based on position and time
            const time = Date.now() / 1000;
            const freq1 = Math.sin((i + progress * 100) * 0.1 + time * 2) * 0.5;
            const freq2 = Math.sin((i + progress * 100) * 0.3 + time * 3) * 0.3;
            const freq3 = Math.sin((i + progress * 100) * 0.5 + time * 5) * 0.2;

            const amplitude = (Math.abs(freq1) + Math.abs(freq2) + Math.abs(freq3)) * intensity;
            const barHeight = amplitude * height * 0.8;

            // Draw bar
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.7;
            ctx.fillRect(
                x + i * barWidth,
                centerY - barHeight / 2,
                barWidth - 1,
                barHeight
            );
        }

        ctx.globalAlpha = 1.0;
    };

    return (
        <div className="fixed bottom-0 left-0 right-0 h-48 pointer-events-none z-10">
            <canvas
                ref={canvasRef}
                width={1920}
                height={192}
                className="w-full h-full"
                style={{ imageRendering: 'auto' }}
            />
        </div>
    );
}

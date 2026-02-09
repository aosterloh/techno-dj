import React, { useCallback, useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { djEngine } from '../audio/DJEngine';
import { Upload, Play, PanelLeftClose, PanelLeftOpen, Pause } from 'lucide-react';

export function Overlay() {
    const addTracks = useStore((state) => state.addTracks);
    const tracks = useStore((state) => state.tracks);
    const isPlaying = useStore((state) => state.isPlaying);
    const currentTrackId = useStore((state) => state.currentTrackId);

    const [progress, setProgress] = React.useState(0);
    const [showSidebar, setShowSidebar] = React.useState(true);

    // Get current track details
    const currentTrack = tracks.find(t => t.id === currentTrackId);

    // Check if any tracks are currently analyzing
    const isAnalyzing = tracks.some(t => t.status === 'loading' || t.status === 'analyzing');

    // Poll progress
    useEffect(() => {
        if (!isPlaying) return;
        let handle: number;
        const update = () => {
            // Use track-relative progress now
            setProgress(djEngine.getCurrentTrackProgress());
            handle = requestAnimationFrame(update);
        };
        update();
        return () => cancelAnimationFrame(handle);
    }, [isPlaying]);

    // Robot Voice Handler
    useEffect(() => {
        let interval: NodeJS.Timeout;

        const speak = () => {
            if (tracks.length === 0) {
                const utterance = new SpeechSynthesisUtterance("Please upload some Techno tracks");
                utterance.rate = 0.9;
                utterance.volume = 0.3; // 30% volume
                utterance.pitch = 0.8; // Robotic low pitch
                window.speechSynthesis.speak(utterance);
            }
        };

        if (tracks.length === 0) {
            // Speak immediately on mount/empty? User said "once every minute".
            // Maybe wait 1 minute first? Or immediate? "when app opens... have a robotic voice say..."
            // Let's speak immediately then interval.
            // But strict read: "wait 1 minute" vs "once every minute". 
            // Usually means [Speak] -> Wait 60s -> [Speak].

            // To be safe and not annoying, let's wait a few seconds first.
            const initialTimer = setTimeout(speak, 2000);
            interval = setInterval(speak, 60000);

            return () => {
                clearTimeout(initialTimer);
                clearInterval(interval);
                window.speechSynthesis.cancel();
            };
        }
    }, [tracks.length]);

    const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            const files = Array.from(e.target.files);
            addTracks(files);
        }
    }, [addTracks]);

    const handlePlay = () => {
        if (!isPlaying && tracks.length > 0) {
            djEngine.startMix().catch(e => console.error("Overlay: startMix failed", e));
        }
    };

    const handleSeek = (e: React.MouseEvent<HTMLElement>) => {
        if (!isPlaying) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const p = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        djEngine.seekToCurrentTrackProgress(p);
        setProgress(p);
    };

    // Generate pseudo-waveform bars
    const waveformBars = React.useMemo(() => {
        return Array.from({ length: 120 }).map((_, i) => {
            const height = 0.3 + Math.random() * 0.7;
            return height;
        });
    }, []);

    // Helper to determine color based on region
    const getBarColor = (index: number, total: number) => {
        const pct = index / total;
        // Assume 16 bars is roughly 15% of track for visualization
        if (pct < 0.15 || pct > 0.85) return 'bg-cyan-400';
        return 'bg-orange-500';
    };

    return (
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none flex flex-col justify-between z-10">
            {/* Header & Sidebar Toggle */}
            <div className="flex justify-between items-start p-8 pointer-events-auto">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => setShowSidebar(!showSidebar)}
                        className="bg-white/10 hover:bg-white/20 p-2 rounded-lg backdrop-blur text-white transition"
                    >
                        {showSidebar ? <PanelLeftClose /> : <PanelLeftOpen />}
                    </button>
                    <h1 className="text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-600 hidden md:block">
                        TECHNO GALAXY
                    </h1>
                    {tracks.length > 0 && (
                        <button
                            onClick={() => {
                                if (isPlaying) {
                                    djEngine.pause();
                                    useStore.getState().setPlaying(false);
                                } else {
                                    if (currentTrackId) {
                                        // Resume if paused
                                        djEngine.resume();
                                        useStore.getState().setPlaying(true);
                                    } else {
                                        // Start from beginning
                                        handlePlay();
                                    }
                                }
                            }}
                            className="bg-white/10 hover:bg-white/20 p-2 rounded-lg backdrop-blur text-white transition"
                            title={isPlaying ? "Pause" : "Play"}
                        >
                            {isPlaying ? <Pause size={24} /> : <Play size={24} />}
                        </button>
                    )}
                </div>

                <label className="flex items-center gap-2 bg-white/10 hover:bg-white/20 px-4 py-2 rounded-lg cursor-pointer backdrop-blur transition text-white">
                    <Upload size={20} />
                    <span>Upload Tracks</span>
                    <input
                        type="file"
                        accept="audio/mp3,audio/wav,audio/mpeg"
                        multiple
                        className="hidden"
                        onChange={handleFileUpload}
                    />
                </label>
            </div>

            {/* Sidebar Track List */}
            {showSidebar && (
                <div className="absolute top-24 left-8 max-h-[60vh] overflow-y-auto w-64 pointer-events-auto bg-black/40 backdrop-blur-md rounded-xl p-4 border border-white/5 transition-all">
                    <h3 className="text-xs font-bold text-gray-400 mb-2 uppercase tracking-wider">Queue</h3>
                    {tracks.map(track => {
                        const artist = track.metadata.artist;
                        const isUnknown = artist === 'Unknown Artist';
                        const isActive = track.id === currentTrackId;

                        return (
                            <div key={track.id} className={`text-sm mb-2 truncate flex flex-col p-2 rounded ${isActive ? 'bg-white/10' : 'opacity-70'}`}>
                                <div className="flex justify-between w-full">
                                    <span className={`font-bold ${isActive ? 'text-blue-400' : 'text-white'}`}>{track.metadata.title}</span>
                                    <span className="text-xs text-gray-400 ml-2">{track.analysis ? `${Math.round(track.analysis.bpm)}` : '...'}</span>
                                </div>
                                {!isUnknown && <span className="text-xs text-gray-400">{artist}</span>}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Empty State */}
            {tracks.length === 0 && (
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-auto">
                    <p className="text-gray-400 mb-4">No tracks in the galaxy.</p>
                </div>
            )}

            {/* Footer Area */}
            <div className="w-full bg-black/60 backdrop-blur-lg border-t border-white/10 pointer-events-auto">
                {/* Waveform Progress Bar */}
                {tracks.length > 0 && (
                    <div
                        className="relative w-full h-24 cursor-pointer group flex items-center px-4 gap-1"
                        onClick={handleSeek}
                    >
                        {/* Playhead Line */}
                        <div
                            className="absolute top-0 bottom-0 w-0.5 bg-white z-20 shadow-[0_0_10px_white]"
                            style={{ left: `${progress * 100}%` }}
                        />

                        {/* Pseudo-Waveform Bars */}
                        {waveformBars.map((h, i) => {
                            const pct = i / waveformBars.length;
                            const isTransitionZone = pct < 0.15 || pct > 0.85;
                            const passed = pct < progress;

                            // Color Logic
                            let barColor = 'bg-zinc-800'; // Default base (Non-active body)

                            if (passed) {
                                // Active / Passed
                                if (isTransitionZone) {
                                    barColor = 'bg-cyan-400 shadow-[0_0_10px_#22d3ee]'; // Active Transition (Blue Glow)
                                } else {
                                    barColor = 'bg-orange-500'; // Active Body (Orange)
                                }
                            } else {
                                // Future / Non-active
                                if (isTransitionZone) {
                                    barColor = 'bg-zinc-600'; // Future Transition (Lighter Gray)
                                }
                            }

                            return (
                                <div
                                    key={i}
                                    className={`flex-1 rounded-full transition-all duration-75 ${barColor}`}
                                    style={{
                                        height: `${h * 100}%`,
                                        opacity: passed ? 1 : 0.5
                                    }}
                                />
                            );
                        })}

                        {/* Hover/Interaction Overlay */}
                        <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                    </div>
                )}

                {/* Footer Controls & Title */}
                <div className="flex items-center justify-between px-8 py-6">
                    {/* Title Display */}
                    <div className="flex-1">
                        {currentTrack ? (
                            <div className="flex flex-col">
                                <h2 className="text-3xl font-black text-white tracking-tight leading-none bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
                                    {currentTrack.metadata.title}
                                </h2>
                                <span className="text-sm font-bold text-blue-400 tracking-wider">
                                    {currentTrack.metadata.artist !== 'Unknown Artist' ? currentTrack.metadata.artist : 'TECHNO GALAXY'}
                                </span>
                            </div>
                        ) : (
                            <span className="text-gray-500">Waiting for Ignition...</span>
                        )}
                    </div>

                    {/* Play Button (Small) */}
                    {/* Play Button or Analysis Status */}
                    {isAnalyzing ? (
                        <div className="flex flex-col items-center justify-center w-40 h-16">
                            <span className="text-cyan-400 font-bold animate-pulse text-sm">ANALYZING BPM...</span>
                            <span className="text-xs text-gray-500">PLEASE WAIT</span>
                        </div>
                    ) : (
                        <button
                            onClick={handlePlay}
                            disabled={isPlaying || tracks.length === 0}
                            className={`
                                w-16 h-16 rounded-full flex items-center justify-center transition
                                ${isPlaying
                                    ? 'bg-blue-600/20 text-blue-400 cursor-default animate-pulse'
                                    : 'bg-white text-black hover:scale-110 shadow-[0_0_20px_rgba(255,255,255,0.4)]'}
                            `}
                        >
                            {isPlaying ? <Pause /> : <Play fill="currentColor" />}
                        </button>
                    )}

                    <div className="flex-1"></div> {/* Spacer for center alignment */}
                </div>
            </div>
        </div>
    );
}

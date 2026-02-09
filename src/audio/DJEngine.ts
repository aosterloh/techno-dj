import * as Tone from 'tone';
import { useStore } from '../store/useStore';
import type { Track } from '../types';

class DJEngine {
    private players: Map<string, Tone.Player> = new Map();
    private crossfader: Tone.CrossFade | null = null;
    private meter: Tone.Meter | null = null;
    private trackStartTimes: Map<string, number> = new Map();
    private masterVolume: Tone.Volume | null = null;

    constructor() { }

    async init() {
        await Tone.start();

        if (!this.masterVolume) {
            this.masterVolume = new Tone.Volume(0).toDestination();
        }

        if (!this.crossfader) {
            this.crossfader = new Tone.CrossFade(0).connect(this.masterVolume);
        }

        if (!this.meter) {
            this.meter = new Tone.Meter();
            this.crossfader.connect(this.meter);
        }

        Tone.Transport.stop();
        Tone.Transport.cancel(); // Clear previous schedules
        Tone.Transport.seconds = 0;
    }

    getAudioLevel(): number {
        if (!this.meter) return 0;
        const level = this.meter.getValue();
        return typeof level === 'number' ? Tone.dbToGain(level) : 0;
    }

    setMasterVolume(volume: number) {
        if (!this.masterVolume) return;
        // Convert 0-1 to decibels (-60dB to 0dB)
        const db = volume === 0 ? -Infinity : Tone.gainToDb(volume);
        this.masterVolume.volume.rampTo(db, 0.1);
    }

    pause() {
        Tone.Transport.pause();
    }

    resume() {
        Tone.Transport.start();
    }

    async loadTrack(track: Track) {
        if (this.players.has(track.id)) return this.players.get(track.id)!;

        return new Promise<Tone.Player>((resolve) => {
            const buffer = new Tone.Buffer(track.url, () => {
                const player = new Tone.Player(buffer);
                this.players.set(track.id, player);
                resolve(player);
            });
        });
    }

    async startMix() {
        console.log("DJEngine: startMix started");
        await this.init();

        useStore.getState().sortPlaylist();
        const tracks = useStore.getState().tracks;

        if (tracks.length === 0) return;

        // Simple check for ready tracks
        const readyTracks = tracks.filter(t => t.status === 'ready');
        if (readyTracks.length === 0) {
            console.warn("[DJEngine] No ready tracks to play");
            return;
        }

        // Reset crossfader
        if (this.crossfader) {
            this.crossfader.fade.value = 0;
        }

        let transportTime = 0;
        const scheduledTracks = new Set<string>();

        for (let i = 0; i < readyTracks.length; i++) {
            const track = readyTracks[i];
            const nextTrack = readyTracks[i + 1];

            // Skip if this track was already scheduled by the previous track's transition
            if (scheduledTracks.has(track.id)) {
                console.log(`[DJEngine] Skipping ${track.metadata.title} - already scheduled in transition`);
                continue;
            }

            await this.scheduleTrack(track, nextTrack, transportTime, i);
            scheduledTracks.add(track.id);

            // If we scheduled a next track in the transition, mark it as scheduled
            if (nextTrack) {
                scheduledTracks.add(nextTrack.id);
            }

            // Start immediately after first track is scheduled
            if (i === 0) {
                console.log("[DJEngine] Starting Transport immediately");
                Tone.Transport.start();
                useStore.getState().setPlaying(true);
                this.syncTrackState();
            }

            // Calculate next start time (8-bar transition)
            // transportTime advances by the solo duration (before transition starts)
            if (track.analysis) {
                const mixPointCS = track.analysis.last16BarsStartTime;
                const startPointCS = track.analysis.firstBarStartTime;
                const soloDuration = mixPointCS - startPointCS;
                transportTime += soloDuration;
            }
        }

        console.log("[DJEngine] All tracks scheduled");
        // Remove duplicate start call
        // Tone.Transport.start();
        // useStore.getState().setPlaying(true);
        // this.syncTrackState();
    }

    private async scheduleTrack(
        track: Track,
        nextTrack: Track | undefined,
        startTime: number,
        index: number
    ) {
        if (!track.analysis || !this.crossfader) return;

        const player = await this.loadTrack(track);
        const { firstBarStartTime, last16BarsStartTime, lastBarEndTime, bpm } = track.analysis;

        const isChannelA = index % 2 === 0;
        const channel = isChannelA ? this.crossfader.a : this.crossfader.b;

        player.disconnect();
        player.connect(channel);

        // Reset Volume (Crossfader handles mix)
        player.volume.value = 0;

        // Ensure player is synced to Transport
        player.sync().start(startTime, firstBarStartTime);
        this.trackStartTimes.set(track.id, startTime);

        console.log(`[DJEngine] Scheduled ${track.metadata.title} at ${startTime}s (Offset: ${firstBarStartTime}s)`);

        // Schedule UI Sync (Optional, but syncTrackState handles it on tick)
        Tone.Transport.schedule((time) => {
            console.log(`[DJEngine] Track ${track.id} passing start point`);
        }, startTime);

        // Handle Mix Out / Transition (8 bars)
        if (nextTrack && nextTrack.analysis) {
            const mixStartTime = startTime + (last16BarsStartTime - firstBarStartTime);
            const mixDuration = lastBarEndTime - last16BarsStartTime;

            console.log(`[DJEngine] 8-bar Transition for ${track.metadata.title}:`);
            console.log(` - Mix Start Time: ${mixStartTime}s`);
            console.log(` - Mix Duration: ${mixDuration}s (8 bars)`);
            console.log(` - Next Track (${nextTrack.metadata.title}) scheduled at: ${mixStartTime}s`);

            // Volume-based Crossfade: Fade out current track
            player.volume.setValueAtTime(0, mixStartTime);
            player.volume.linearRampToValueAtTime(-Infinity, mixStartTime + mixDuration);
            console.log(`[DJEngine] Volume fade: ${track.metadata.title} 0dB → -∞dB over ${mixDuration.toFixed(1)}s`);

            // Schedule Crossfader Automation (for channel switching)
            if (this.crossfader) {
                const targetFade = isChannelA ? 1 : 0;
                this.crossfader.fade.setValueAtTime(isChannelA ? 0 : 1, mixStartTime);
                this.crossfader.fade.linearRampToValueAtTime(targetFade, mixStartTime + mixDuration);
            }

            // Beatmatch - Perfect Beat Alignment + Volume Fade In
            // CRITICAL: Schedule next track to START at mixStartTime (8-bar overlap!)
            this.loadTrack(nextTrack).then(nextPlayer => {
                const nextBPM = nextTrack.analysis!.bpm;
                const matchRate = bpm / nextBPM;

                console.log(`[DJEngine] Beatmatching: ${nextBPM} BPM → ${bpm} BPM (rate: ${matchRate.toFixed(3)})`);

                // Connect next player to its channel
                const nextIsChannelA = (index + 1) % 2 === 0;
                const nextChannel = nextIsChannelA ? this.crossfader!.a : this.crossfader!.b;
                nextPlayer.disconnect();
                nextPlayer.connect(nextChannel);

                // Volume Fade In: Start silent, fade in over 8 bars
                nextPlayer.volume.setValueAtTime(-Infinity, mixStartTime);
                nextPlayer.volume.linearRampToValueAtTime(0, mixStartTime + mixDuration);
                console.log(`[DJEngine] Volume fade: ${nextTrack.metadata.title} -∞dB → 0dB over ${mixDuration.toFixed(1)}s`);

                // **CRITICAL FIX**: Start next track at mixStartTime (creates 8-bar overlap!)
                nextPlayer.sync().start(mixStartTime, nextTrack.analysis!.firstBarStartTime);
                this.trackStartTimes.set(nextTrack.id, mixStartTime);
                console.log(`[DJEngine] ✅ Next track STARTS at ${mixStartTime}s (8-bar overlap begins!)`);

                // Professional DJ beatmatching strategy:
                // 1. Match incoming track to current track BPM at transition start
                // 2. HOLD matched BPM during ENTIRE crossfade (perfect beat alignment)
                // 3. Ramp to natural BPM AFTER crossfade completes (over 30s)

                // Set matched rate at transition start
                Tone.Transport.schedule(() => {
                    nextPlayer.playbackRate = matchRate;
                    console.log(`[DJEngine] Beat alignment: Set rate to ${matchRate.toFixed(3)} at transition start`);
                }, mixStartTime);

                // Ramp to natural BPM after crossfade (using small steps for smooth transition)
                const rampStart = mixStartTime + mixDuration;
                const rampDuration = 30;
                const steps = 60; // 60 steps over 30s = smooth ramp

                for (let i = 0; i <= steps; i++) {
                    const t = i / steps;
                    const scheduleTime = rampStart + (t * rampDuration);
                    const rate = matchRate + (1 - matchRate) * t;

                    Tone.Transport.schedule(() => {
                        nextPlayer.playbackRate = rate;
                    }, scheduleTime);
                }

                console.log(`[DJEngine] Beat alignment: Holding ${bpm} BPM for ${mixDuration.toFixed(1)}s, then ramping to ${nextBPM} BPM over 30s`);
            });

        } else {
            // Stop at end
            const endTime = startTime + (lastBarEndTime - firstBarStartTime);
            Tone.Transport.schedule((time) => {
                player.stop(time);
                Tone.Transport.stop(time + 1);
                useStore.getState().setPlaying(false);
            }, endTime);
        }
    }

    getTotalDuration(): number {
        let maxTime = 1;
        this.trackStartTimes.forEach((start, id) => {
            const tracks = useStore.getState().tracks;
            const track = tracks.find(t => t.id === id);
            if (track && track.analysis) {
                const duration = track.analysis.lastBarEndTime - track.analysis.firstBarStartTime;
                if (start + duration > maxTime) maxTime = start + duration;
            }
        });
        return maxTime;
    }

    getProgress(): number {
        const current = Tone.Transport.seconds;
        const total = this.getTotalDuration();
        return Math.min(Math.max(current / total, 0), 1);
    }

    seekToProgress(progress: number) {
        const total = this.getTotalDuration();
        const targetTime = total * progress;
        Tone.Transport.seconds = targetTime;
        this.syncTrackState();

        // When seeking with callback-based scheduling, 
        // Tone.js events might not fire if skipped over?
        // Tone.Transport.seconds = X should trigger events if correct context.
        // But players might need manual re-triggering if using 'start(time)' relative to transport.
        // Tone.Player.sync().start() handles this automatically!
        // So we should use sync() within scheduleTrack if possible.
        // In this reverted version, I am using player.start(time) inside a transport schedule callback.
        // This is NOT seek safe.
        // To be seek safe, we must use player.sync().start(startTime, offset).

        // Re-adding sync logic to scheduleTrack:
    }

    getCurrentTrackProgress(): number {
        const time = Tone.Transport.seconds;
        let activeTrackId: string | null = null;
        let startTime = 0;
        let duration = 1;

        // Find active track
        // We iterate and find the latest start time <= current time
        for (const [id, start] of this.trackStartTimes.entries()) {
            if (time >= start) {
                if (!activeTrackId || start > startTime) {
                    activeTrackId = id;
                    startTime = start;
                }
            }
        }

        if (activeTrackId) {
            const tracks = useStore.getState().tracks;
            const track = tracks.find(t => t.id === activeTrackId);
            if (track && track.analysis) {
                duration = track.analysis.lastBarEndTime - track.analysis.firstBarStartTime;
            }
        }

        if (duration === 0) return 0;
        return Math.min(Math.max((time - startTime) / duration, 0), 1);
    }

    seekToCurrentTrackProgress(progress: number) {
        const currentId = useStore.getState().currentTrackId;
        if (!currentId || !this.trackStartTimes.has(currentId)) return;

        const startTime = this.trackStartTimes.get(currentId)!;
        const tracks = useStore.getState().tracks;
        const track = tracks.find(t => t.id === currentId);

        if (track && track.analysis) {
            const duration = track.analysis.lastBarEndTime - track.analysis.firstBarStartTime;
            const targetTime = startTime + (progress * duration);
            Tone.Transport.seconds = targetTime;
            this.syncTrackState();

            // Rewrite Transition Logic on Seek
            // "The current song and the next song should transition over 16 bars"
            // If we are near the end, ensure next track is scheduled and crossfader is correct.
            // We can re-call scheduleTrack? No, that creates new players.
            // We should just re-apply automation.

            // Check if we are in transition zone (8 bars)
            const mixOutStart = track.analysis.last16BarsStartTime;
            // In scheduleTrack we used: mixStartTime = startTime + (last16BarsStartTime - firstBarStartTime)
            // analysis.last16BarsStartTime is time in file.
            // startTime is Transport time when track started.
            // So Transport Mix Start = startTime + (track.analysis.last16BarsStartTime - track.analysis.firstBarStartTime)

            const mixStartTime = startTime + (track.analysis.last16BarsStartTime - track.analysis.firstBarStartTime);
            const mixDuration = track.analysis.lastBarEndTime - track.analysis.last16BarsStartTime;

            const tracks = useStore.getState().tracks;
            const currentIndex = tracks.findIndex(t => t.id === currentId);
            const isChannelA = currentIndex % 2 === 0;

            // Re-schedule Crossfader Logic
            if (this.crossfader) {
                // Cancel future events
                this.crossfader.fade.cancelScheduledValues(Tone.Transport.seconds);

                // If before mix (not in transition yet)
                if (Tone.Transport.seconds < mixStartTime) {
                    // Fully on current channel
                    this.crossfader.fade.setValueAtTime(isChannelA ? 0 : 1, Tone.Transport.seconds);

                    // Schedule the future transition
                    this.crossfader.fade.setValueAtTime(isChannelA ? 0 : 1, mixStartTime);
                    this.crossfader.fade.linearRampToValueAtTime(isChannelA ? 1 : 0, mixStartTime + mixDuration);
                }
                // If during mix (in transition)
                else if (Tone.Transport.seconds >= mixStartTime && Tone.Transport.seconds < mixStartTime + mixDuration) {
                    // Calculate where we are in the transition
                    const mixProgress = (Tone.Transport.seconds - mixStartTime) / mixDuration;

                    // Crossfader: 0 = all A, 1 = all B
                    // If current is A (0), we fade from 0 to 1 (A fades out, B fades in)
                    // If current is B (1), we fade from 1 to 0 (B fades out, A fades in)
                    const startFade = isChannelA ? 0 : 1;
                    const endFade = isChannelA ? 1 : 0;
                    const currentFade = startFade + (endFade - startFade) * mixProgress;

                    this.crossfader.fade.setValueAtTime(currentFade, Tone.Transport.seconds);
                    this.crossfader.fade.linearRampToValueAtTime(endFade, mixStartTime + mixDuration);
                }
                // If after mix (next track has fully taken over)
                else {
                    this.crossfader.fade.setValueAtTime(isChannelA ? 1 : 0, Tone.Transport.seconds);
                }
            }

            // Re-apply beatmatching for next track (critical for beat alignment after seek!)
            const nextTrack = tracks[currentIndex + 1];
            if (nextTrack && nextTrack.analysis && track.analysis) {
                this.loadTrack(nextTrack).then(nextPlayer => {
                    const currentBPM = track.analysis!.bpm;
                    const nextBPM = nextTrack.analysis!.bpm;
                    const matchRate = currentBPM / nextBPM;

                    // Case 1: Before transition starts - set to natural BPM
                    if (Tone.Transport.seconds < mixStartTime) {
                        nextPlayer.playbackRate = 1;

                        // Schedule beatmatching for future transition
                        Tone.Transport.schedule(() => {
                            nextPlayer.playbackRate = matchRate;
                        }, mixStartTime);

                        console.log(`[DJEngine] Seek before transition: Reset to natural BPM, scheduled beatmatching at ${mixStartTime.toFixed(1)}s`);
                    }
                    // Case 2: During transition - apply matched BPM immediately
                    else if (Tone.Transport.seconds < mixStartTime + mixDuration) {
                        nextPlayer.playbackRate = matchRate;
                        console.log(`[DJEngine] Seek during transition: Applied beatmatching at ${matchRate.toFixed(3)}`);
                    }
                    // Case 3: After transition - should be ramping to natural BPM
                    else {
                        const currentRate = nextPlayer.playbackRate;
                        if (Math.abs(currentRate - 1) > 0.01) {
                            // Schedule gradual ramp to 1.0
                            const rampDuration = 10;
                            const steps = 20;
                            for (let i = 0; i <= steps; i++) {
                                const t = i / steps;
                                const scheduleTime = Tone.Transport.seconds + (t * rampDuration);
                                const rate = currentRate + (1 - currentRate) * t;
                                Tone.Transport.schedule(() => {
                                    nextPlayer.playbackRate = rate;
                                }, scheduleTime);
                            }
                            console.log(`[DJEngine] Seek after transition: Ramping from ${currentRate.toFixed(3)} to natural BPM`);
                        }
                    }
                });
            }
        }
    }

    syncTrackState() {
        const time = Tone.Transport.seconds;
        let activeTrackId: string | null = null;
        let maxStartTime = -1;
        this.trackStartTimes.forEach((start, id) => {
            if (time >= start) {
                if (start > maxStartTime) {
                    activeTrackId = id;
                    maxStartTime = start;
                }
            }
        });
        if (activeTrackId) {
            useStore.setState({ currentTrackId: activeTrackId });
        }
    }

    getTransitionProgress(): number {
        // Returns 0..1 representing the "Mix Out" progress of the CURRENT track.
        // 0 = Not in Mix Out
        // 0..1 = Fading Out (Next track fading in)

        const currentId = useStore.getState().currentTrackId;
        if (!currentId || !this.trackStartTimes.has(currentId)) return 0;

        const startTime = this.trackStartTimes.get(currentId)!;
        const tracks = useStore.getState().tracks;
        const track = tracks.find(t => t.id === currentId);

        if (!track || !track.analysis) return 0;

        const time = Tone.Transport.seconds;
        const relativeTime = time - startTime;

        const mixOutStart = track.analysis.last16BarsStartTime - track.analysis.firstBarStartTime;
        const mixOutEnd = track.analysis.lastBarEndTime - track.analysis.firstBarStartTime;

        if (relativeTime < mixOutStart) return 0;
        if (relativeTime >= mixOutEnd) return 1;

        const progress = (relativeTime - mixOutStart) / (mixOutEnd - mixOutStart);
        return Math.max(0, Math.min(1, progress));
    }
}

export const djEngine = new DJEngine();

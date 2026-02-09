import { useStore } from '../store/useStore';
import { Planet } from './Planet';

export function Planets() {
    const tracks = useStore((state) => state.tracks);
    const currentTrackId = useStore((state) => state.currentTrackId);

    // Determine which tracks are "queued"
    // If nothing is playing, maybe show all starting from index 0?
    // If playing, show index+1 onwards.

    const currentIndex = currentTrackId
        ? tracks.findIndex(t => t.id === currentTrackId)
        : -1;

    // If not playing, we verify if there are tracks. 
    // If currentIndex is -1 but tracks exist, maybe we haven't started playing?
    // The requirement says "Playing songs ... sun ... queued songs ... planets".
    // So if nothing is playing, maybe the first song is the sun waiting to start?
    // Or maybe no sun text, and first song is closest planet.

    // Logic: 
    // If currentTrackId is set, that is Sun. Tracks after are Planets.
    // If currentTrackId is null, but tracks exist, maybe render them all as planets? 
    // Or render first as potential sun?

    // Let's go with: Tracks after current track are planets.

    const queuedTracks = currentIndex === -1
        ? tracks // All tracks are planets if nothing playing
        : tracks.slice(currentIndex + 1);

    return (
        <group>
            {queuedTracks.map((track, i) => (
                <Planet key={track.id} track={track} index={i} />
            ))}
        </group>
    );
}

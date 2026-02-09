import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Mesh, Color, MathUtils } from 'three';
import { Text, MeshDistortMaterial } from '@react-three/drei';
import { useStore } from '../store/useStore';
import { djEngine } from '../audio/DJEngine';
import { VolumeKnob } from './VolumeKnob';

// Magma gradient params (dark red center -> bright orange/yellow edges)
const MAGMA_PARAMS = {
    colorA: '#1a0500', // Very dark red/brown (center)
    colorB: '#ffaa00', // Bright yellow/orange (used for Rays)
    emissive: '#ff6600', // Bright orange emissive (edges)
    distort: 0.15
};

function SunRays({ level, color }: { level: number, color: string }) {
    const raysRef = useRef<Mesh[]>([]);
    const count = 12;

    useFrame((state, delta) => {
        raysRef.current.forEach((mesh, i) => {
            if (!mesh) return;
            // Pulse rays
            const baseScale = 1 + (Math.sin(state.clock.elapsedTime * 2 + i) * 0.2);
            const audioScale = 1 + (level * 2); // React strongly to beat

            // Random jitter
            const jitter = Math.sin(state.clock.elapsedTime * 10 + i * 5) * 0.1;

            mesh.scale.set(0.1, (6 + level * 5) * baseScale, 0.1);
            mesh.rotation.z += delta * 0.2 * (i % 2 === 0 ? 1 : -1);
        });
    });

    return (
        <group>
            {Array.from({ length: count }).map((_, i) => {
                const angle = (i / count) * Math.PI * 2;
                return (
                    <mesh
                        key={i}
                        ref={(el) => raysRef.current[i] = el!}
                        rotation={[0, 0, angle]}
                        position={[0, 0, 0]}
                    >
                        <planeGeometry args={[1, 1]} />
                        <meshBasicMaterial
                            color={color}
                            transparent
                            opacity={0.6}
                            side={2} // Double side
                        />
                    </mesh>
                );
            })}
        </group>
    );
}

export function Sun() {
    const meshRef = useRef<Mesh>(null);
    const currentTrackId = useStore((state) => state.currentTrackId);
    const tracks = useStore((state) => state.tracks);
    const masterVolume = useStore((state) => state.masterVolume);
    const currentTrack = tracks.find((t) => t.id === currentTrackId);

    // Use fixed params unless we want to vary magma intensity
    const params = MAGMA_PARAMS;

    // Ref for transition state
    const isTransitioningRef = useRef(false);

    useFrame((state, delta) => {
        if (meshRef.current) {
            meshRef.current.rotation.y += delta * 0.1;

            const level = djEngine.getAudioLevel();

            // Base scale from volume: 0% = 0.3 (planet size), 100% = 1.0 (full sun)
            const volumeScale = 0.3 + (masterVolume * 0.7);

            // Audio reactive pulse on top of volume scale
            const audioPulse = level * 0.3;
            const finalScale = volumeScale + audioPulse;

            meshRef.current.scale.setScalar(finalScale);

            // Check transition state
            const isTrans = djEngine.getTransitionProgress() > 0;
            isTransitioningRef.current = isTrans;

            const mat = meshRef.current.material as any;
            if (mat) {
                const time = state.clock.elapsedTime;

                if (isTrans) {
                    // Transition: Blue/White/Cyan morphing
                    const targetColor = new Color('#0088ff');
                    const targetEmissive = new Color('#00ffff');
                    mat.color.lerp(targetColor, delta * 2);
                    mat.emissive.lerp(targetEmissive, delta * 2);
                } else {
                    // Normal: Hot lava morphing colors
                    // Create dynamic lava colors that morph between:
                    // Deep red -> Orange -> Yellow -> Bright orange -> Deep red
                    const cycle = Math.sin(time * 0.5) * 0.5 + 0.5; // 0 to 1
                    const beatPulse = level * 0.5; // Audio reactive

                    // Color cycling through lava spectrum
                    let r, g, b;
                    if (cycle < 0.33) {
                        // Deep red to orange
                        const t = cycle / 0.33;
                        r = 0.1 + t * 0.9; // Dark red to bright
                        g = t * 0.4; // Add orange
                        b = 0.0;
                    } else if (cycle < 0.66) {
                        // Orange to yellow
                        const t = (cycle - 0.33) / 0.33;
                        r = 1.0;
                        g = 0.4 + t * 0.6; // Orange to yellow
                        b = 0.0;
                    } else {
                        // Yellow back to deep red
                        const t = (cycle - 0.66) / 0.34;
                        r = 1.0 - t * 0.9;
                        g = 1.0 - t * 1.0;
                        b = 0.0;
                    }

                    // Add beat reactivity
                    r = Math.min(1, r + beatPulse);
                    g = Math.min(1, g + beatPulse * 0.5);

                    const lavaColor = new Color(r, g, b);

                    // Emissive also morphs for glowing lava effect
                    const emissiveIntensity = 6 + (Math.sin(time * 2) * 2) + (level * 4);
                    const emissiveR = 1.0;
                    const emissiveG = 0.3 + (Math.sin(time * 1.5) * 0.3);
                    const emissiveB = 0.0;
                    const lavaEmissive = new Color(emissiveR, emissiveG, emissiveB);

                    mat.color.lerp(lavaColor, delta * 3);
                    mat.emissive.lerp(lavaEmissive, delta * 3);
                    mat.emissiveIntensity = emissiveIntensity;
                }
            }
        }
    });

    return (
        <group>
            {/* The Sun Mesh */}
            <mesh ref={meshRef}>
                <sphereGeometry args={[4, 128, 128]} />
                {/* 
                   Magma Look:
                   Dark surface (Crust) with Bright Emissive (Lava).
                   Low distortion to keep it round.
                   High speed for boiling effect.
                */}
                <MeshDistortMaterial
                    color={params.colorA} // Very dark red/brown center
                    emissive={params.emissive} // Bright orange edges
                    emissiveIntensity={6} // Very high intensity for strong glow
                    roughness={0.9} // Very rough for magma texture
                    metalness={0.0} // No metallic for organic look
                    distort={0.15} // Low distortion = Round Edges
                    speed={2} // Fast boiling
                />
            </mesh>

            <SunRaysSmart color={isTransitioningRef.current ? '#00ffff' : params.colorB} />

            {/* Volume Knob in the center */}
            <VolumeKnob />

            {/* Track Info Text (Artist Only) */}

        </group>
    );
}

function SunRaysSmart({ color }: { color: string }) {
    const groupRef = useRef<THREE.Group>(null);
    const count = 16;

    useFrame((state, delta) => {
        if (!groupRef.current) return;

        const level = djEngine.getAudioLevel();
        const time = state.clock.elapsedTime;

        groupRef.current.children.forEach((mesh, i) => {
            // Pulse rays
            const angleOffset = i * 0.5;
            const wave = Math.sin(time * 3 + angleOffset);

            // Length reacts to bass/level
            const length = 5 + (level * 10) + (wave * 2);

            mesh.scale.set(0.1 + (level * 0.2), length, 1);

            // Rotate the whole ring slightly? Or individual rays?
            // Let's rotate the whole group outside loop
        });

        groupRef.current.rotation.z += delta * 0.1;
    });

    return (
        <group ref={groupRef}>
            {Array.from({ length: count }).map((_, i) => {
                const angle = (i / count) * Math.PI * 2;
                return (
                    <mesh
                        key={i}
                        position={[Math.cos(angle) * 4, Math.sin(angle) * 4, 0]}
                        rotation={[0, 0, angle + Math.PI / 2]} // Point outward
                    >
                        <planeGeometry args={[1, 1]} />
                        {/* 1x1 plane, scaled to be long rays */}
                        <meshBasicMaterial
                            color={color}
                            transparent
                            opacity={0.4}
                            side={2}
                            blending={2} // Additive blending
                        />
                    </mesh>
                );
            })}
        </group>
    );
}

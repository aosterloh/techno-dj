import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import type { Track } from '../types';
import { djEngine } from '../audio/DJEngine';

interface PlanetProps {
    track: Track;
    index: number;
}

export function Planet({ track, index }: PlanetProps) {
    const meshRef = useRef<THREE.Mesh>(null);
    const groupRef = useRef<THREE.Group>(null);

    // Configuration
    // Index 0 = Next Track (Closest)
    const isNext = index === 0;

    const baseRadius = 10; // Increased from 6
    const spacing = 3;
    const orbitRadius = baseRadius + (index * spacing);

    // Slower orbits further out
    const speed = 0.2 / (Math.sqrt(orbitRadius) * 0.5);

    // Spread them out
    const startAngle = (index * 2.5) % (Math.PI * 2);

    useFrame((state, delta) => {
        if (!meshRef.current || !groupRef.current) return;

        // Get Transition Progress (0..1)
        // We only care if we are the First Planet (Next Track)
        const transitionProgress = index === 0 ? djEngine.getTransitionProgress() : 0;

        // --- 1. Base Orbit Logic (Elliptical Orbits) ---
        const time = state.clock.elapsedTime;

        // Each planet gets its own orbit parameters
        const orbitSpeed = speed; // Already defined in component scope
        const angle = startAngle + (time * orbitSpeed);

        // Elliptical orbit parameters
        // Semi-major axis (horizontal radius)
        const semiMajorAxis = orbitRadius;
        // Semi-minor axis (vertical radius) - creates ellipse
        // Different eccentricity for each planet
        const eccentricity = 0.3 + (index * 0.1); // Varies from 0.3 to more elliptical
        const semiMinorAxis = semiMajorAxis * Math.sqrt(1 - eccentricity * eccentricity);

        // Calculate elliptical orbit position
        const orbitX = Math.cos(angle) * semiMajorAxis;
        const orbitZ = Math.sin(angle) * semiMinorAxis;

        // Add slight bobbing for visual interest
        const orbitY = Math.sin(time * 0.5 + index) * 0.3;

        // --- 2. Morph Logic (Interpolate to Sun) ---
        // Target: Center (0,0,0)

        // Lerp Position
        groupRef.current.position.set(
            THREE.MathUtils.lerp(orbitX, 0, transitionProgress),
            THREE.MathUtils.lerp(orbitY, 0, transitionProgress),
            THREE.MathUtils.lerp(orbitZ, 0, transitionProgress)
        );

        // Lerp Scale: All planets start at 1.2, morph to Sun size (4) during transition
        const planetScale = 1.2; // Uniform size for all planets
        const sunScale = 4; // Sun size
        const currentScale = THREE.MathUtils.lerp(planetScale, sunScale, transitionProgress);
        meshRef.current.scale.setScalar(currentScale);

        // Rotation (Always spin)
        meshRef.current.rotation.y += delta;
        meshRef.current.rotation.z += delta * 0.5;

        // --- 3. Material Morph (Neon -> Magma) ---
        const mat = meshRef.current.material as any;
        if (mat) {
            const neonColor = new THREE.Color(color);
            const magmaCrust = new THREE.Color('#2a0500'); // From Sun.tsx
            const magmaEmit = new THREE.Color('#ff4400'); // From Sun.tsx

            // Interpolate color and emissive
            mat.color.lerpColors(neonColor, magmaCrust, transitionProgress);
            mat.emissive.lerpColors(neonColor, magmaEmit, transitionProgress);
            mat.emissiveIntensity = THREE.MathUtils.lerp(2, 4, transitionProgress);
        }
    });

    // Uniform base size for geometry (scaling happens in useFrame)
    const size = 1;

    // Neon Palette
    const neons = [
        '#ff00ff', // Magenta
        '#00ffff', // Cyan
        '#00ff00', // Lime
        '#9D00FF', // Electric Purple
        '#FF0099', // Hot Pink
        '#FFFF00'  // Yellow
    ];

    const color = neons[index % neons.length];

    return (
        <group ref={groupRef}>
            <mesh ref={meshRef}>
                <sphereGeometry args={[size, 32, 32]} />
                <meshStandardMaterial
                    color={color}
                    emissive={color}
                    emissiveIntensity={2}
                    roughness={0.4}
                    metalness={0.8}
                    toneMapped={false}
                />
            </mesh>

            {/* Halo/Glow ring */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
                <ringGeometry args={[size * 1.2, size * 1.3, 32]} />
                <meshBasicMaterial color={color} side={2} transparent opacity={0.5} />
            </mesh>

            <Text
                position={[0, size + 1.5, 0]}
                fontSize={0.4}
                color="white"
                anchorX="center"
                anchorY="bottom"
                outlineWidth={0.02}
                outlineColor="#000"
            >
                {track.metadata.artist}
                {'\n'}
                {track.metadata.title}
                {'\n'}
                {track.analysis ? `${Math.round(track.analysis.bpm)} BPM` : ''}
            </Text>
        </group>
    );
}

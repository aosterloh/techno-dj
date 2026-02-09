import { useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { djEngine } from '../audio/DJEngine';
import { Html } from '@react-three/drei';

export function VolumeKnob() {
    const knobRef = useRef<THREE.Group>(null);
    const [volume, setVolume] = useState(1.0); // 0.0 to 1.0
    const [isDragging, setIsDragging] = useState(false);
    const { camera, gl } = useThree();

    // Handle mouse interaction
    const handlePointerDown = (e: any) => {
        e.stopPropagation();
        setIsDragging(true);
        gl.domElement.style.cursor = 'grabbing';
    };

    const handlePointerUp = () => {
        setIsDragging(false);
        gl.domElement.style.cursor = 'pointer';
    };

    const handlePointerMove = (e: any) => {
        if (!isDragging) return;
        e.stopPropagation();

        // Calculate volume based on vertical mouse movement
        const delta = -e.movementY * 0.01;
        const newVolume = Math.max(0, Math.min(1, volume + delta));
        setVolume(newVolume);

        // Update master volume (you'll need to add this to DJEngine)
        if (djEngine.setMasterVolume) {
            djEngine.setMasterVolume(newVolume);
        }
    };

    // Rotate knob based on volume
    useFrame(() => {
        if (knobRef.current) {
            const rotation = (volume - 0.5) * Math.PI * 1.5; // -135° to +135°
            knobRef.current.rotation.z = rotation;
        }
    });

    return (
        <group position={[0, 0, 0]}>
            {/* Knob base (ring) */}
            <mesh position={[0, 0, 0]}>
                <torusGeometry args={[1.5, 0.2, 16, 32]} />
                <meshStandardMaterial
                    color="#333333"
                    metalness={0.8}
                    roughness={0.2}
                />
            </mesh>

            {/* Volume indicator marks */}
            {[...Array(11)].map((_, i) => {
                const angle = (i / 10 - 0.5) * Math.PI * 1.5;
                const radius = 1.8;
                const x = Math.cos(angle + Math.PI / 2) * radius;
                const y = Math.sin(angle + Math.PI / 2) * radius;
                const isActive = i / 10 <= volume;

                return (
                    <mesh key={i} position={[x, y, 0.1]}>
                        <cylinderGeometry args={[0.05, 0.05, 0.1, 8]} />
                        <meshStandardMaterial
                            color={isActive ? '#00ff00' : '#444444'}
                            emissive={isActive ? '#00ff00' : '#000000'}
                            emissiveIntensity={isActive ? 2 : 0}
                            toneMapped={false}
                        />
                    </mesh>
                );
            })}

            {/* Rotating knob */}
            <group
                ref={knobRef}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerMove={handlePointerMove}
                onPointerLeave={handlePointerUp}
            >
                {/* Knob body */}
                <mesh position={[0, 0, 0.2]}>
                    <cylinderGeometry args={[1, 1.2, 0.4, 32]} />
                    <meshStandardMaterial
                        color="#1a1a1a"
                        metalness={0.9}
                        roughness={0.1}
                    />
                </mesh>

                {/* Knob top */}
                <mesh position={[0, 0, 0.5]}>
                    <cylinderGeometry args={[0.9, 1, 0.2, 32]} />
                    <meshStandardMaterial
                        color="#ff6b35"
                        metalness={0.8}
                        roughness={0.2}
                        emissive="#ff6b35"
                        emissiveIntensity={0.5}
                    />
                </mesh>

                {/* Indicator line */}
                <mesh position={[0, 0.7, 0.6]} rotation={[Math.PI / 2, 0, 0]}>
                    <boxGeometry args={[0.1, 0.5, 0.1]} />
                    <meshStandardMaterial
                        color="#ffffff"
                        emissive="#ffffff"
                        emissiveIntensity={2}
                        toneMapped={false}
                    />
                </mesh>
            </group>

            {/* Volume percentage label */}
            <Html position={[0, -2.5, 0]} center>
                <div style={{
                    color: '#ffffff',
                    fontSize: '24px',
                    fontWeight: 'bold',
                    fontFamily: 'monospace',
                    textAlign: 'center',
                    textShadow: '0 0 10px rgba(0,0,0,0.8)',
                    pointerEvents: 'none',
                    userSelect: 'none'
                }}>
                    {Math.round(volume * 100)}%
                </div>
            </Html>
        </group>
    );
}

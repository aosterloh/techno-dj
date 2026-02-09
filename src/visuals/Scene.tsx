import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import { Sun } from './Sun';
import { Planets } from './Planets';

export function Scene() {
    return (
        <>
            <color attach="background" args={['#000000']} />

            {/* Galaxy Background */}
            <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />

            {/* Lighting */}
            <ambientLight intensity={0.2} />
            <pointLight position={[0, 0, 0]} intensity={2} color="#ffaa00" distance={50} decay={2} />

            {/* Objects */}
            <Sun />
            <Planets />

            {/* Camera Controls */}
            <OrbitControls
                enableZoom={true}
                enablePan={false}
                maxPolarAngle={Math.PI / 1.5}
                minDistance={10}
                maxDistance={60}
            />
        </>
    );
}

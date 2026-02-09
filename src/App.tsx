import { Canvas } from '@react-three/fiber';
import { Scene } from './visuals/Scene';
import { Overlay } from './components/Overlay';
import { TrackProcessor } from './components/TrackProcessor';
import { WaveformDisplay } from './components/WaveformDisplay';

export default function App() {
  return (
    <div className="w-full h-screen bg-black relative overflow-hidden">
      <Canvas
        camera={{ position: [0, 20, 30], fov: 45 }}
        gl={{ antialias: true }}
      >
        <Scene />
      </Canvas>
      <Overlay />
      <WaveformDisplay />
      <TrackProcessor />
    </div>
  );
}

import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Stars, Sky, Html } from "@react-three/drei";
import * as THREE from "three";
import { declination, hourAngle, solarElevation, solarAzimuth, deg } from "@/lib/solar";

interface SceneProps {
  rows: number;            // 1..10
  cols?: number;           // default 10
  tilts: number[];         // per-row tilt (deg)
  azimuths?: number[];     // per-row azimuth γp (deg)
  time: number;            // 6..18 (solar hours)
  latitude: number;
  dayOfYear: number;
  bestTilt: number;
  bestAzimuth?: number;
  selected?: { row: number; col: number } | null;
  onSelect?: (sel: { row: number; col: number } | null) => void;
  /** Per-panel manual overrides, keyed "row-col" */
  overrides?: Record<string, { tilt: number; azimuth: number }>;
}

const PANEL_W = 1.8;
const PANEL_H = 1.1;
const PANEL_SPACING_X = 2.4;
const PANEL_SPACING_Z = 3.0;

function Panel({
  tilt,
  azimuth = 0,
  position,
  selected,
  onClick,
}: {
  tilt: number;
  azimuth?: number;
  position: [number, number, number];
  selected?: boolean;
  onClick?: (e: { stopPropagation: () => void }) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!ref.current) return;
    // dual axis: z-rotation = tilt β (east↔west), x-rotation = azimuth γp (north↔south)
    ref.current.rotation.z = THREE.MathUtils.lerp(ref.current.rotation.z, deg(tilt), 0.12);
    ref.current.rotation.x = THREE.MathUtils.lerp(ref.current.rotation.x, deg(azimuth), 0.12);
  });
  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.08, 0.7, 12]} />
        <meshStandardMaterial color="#5a6478" metalness={0.7} roughness={0.4} />
      </mesh>
      <group ref={ref} position={[0, 0.75, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[PANEL_W, 0.04, PANEL_H]} />
          <meshStandardMaterial
            color={selected ? "#fbbf24" : "#60a5fa"}
            metalness={0.6}
            roughness={0.25}
            emissive={selected ? "#f59e0b" : "#3b82f6"}
            emissiveIntensity={selected ? 0.9 : 0.35}
          />
        </mesh>
        {Array.from({ length: 6 }).map((_, i) => (
          <mesh key={`v${i}`} position={[-PANEL_W / 2 + 0.15 + i * (PANEL_W - 0.3) / 5, 0.022, 0]}>
            <boxGeometry args={[0.01, 0.001, PANEL_H - 0.1]} />
            <meshBasicMaterial color="#3a4a7e" />
          </mesh>
        ))}
        {Array.from({ length: 4 }).map((_, i) => (
          <mesh key={`h${i}`} position={[0, 0.022, -PANEL_H / 2 + 0.15 + i * (PANEL_H - 0.3) / 3]}>
            <boxGeometry args={[PANEL_W - 0.1, 0.001, 0.01]} />
            <meshBasicMaterial color="#3a4a7e" />
          </mesh>
        ))}
        <mesh>
          <boxGeometry args={[PANEL_W + 0.06, 0.05, PANEL_H + 0.06]} />
          <meshStandardMaterial
            color={selected ? "#fde68a" : "#8a93a8"}
            metalness={0.9}
            roughness={0.3}
            transparent
            opacity={selected ? 0.7 : 0.35}
          />
        </mesh>
      </group>
    </group>
  );
}

function Sun({ position, intensity }: { position: [number, number, number]; intensity: number }) {
  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[1.6, 32, 32]} />
        <meshBasicMaterial color="#ffd17a" />
      </mesh>
      <pointLight color="#ffb347" intensity={intensity * 2} distance={120} decay={1.4} />
      {/* Glow halo */}
      <mesh>
        <sphereGeometry args={[2.8, 32, 32]} />
        <meshBasicMaterial color="#ffb84d" transparent opacity={0.18} />
      </mesh>
      <mesh>
        <sphereGeometry args={[4.2, 32, 32]} />
        <meshBasicMaterial color="#ff8c3a" transparent opacity={0.08} />
      </mesh>
    </group>
  );
}

function Ground({ width, depth }: { width: number; depth: number }) {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, 0, 0]}>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color="#1a2238" roughness={0.95} metalness={0.05} />
      </mesh>
      <gridHelper args={[Math.max(width, depth), 32, "#2c3a5e", "#1f2942"]} position={[0, 0.01, 0]} />
    </>
  );
}

export function Scene3D({ rows, cols = 10, tilts, azimuths, time, latitude, dayOfYear: doy, bestTilt, bestAzimuth = 0, selected, onSelect, overrides }: SceneProps) {
  const delta = declination(doy);
  const omega = hourAngle(time);
  const alpha = solarElevation(latitude, delta, omega);
  const azimuth = solarAzimuth(latitude, delta, omega, alpha);

  // Sun position: distance r, elevation α, azimuth γ (0°=N, 90°=E, 180°=S, 270°=W)
  // Map to scene: x = east(+)/west(-), z = north(-)/south(+), y = up
  const r = 30;
  const sunPos = useMemo<[number, number, number]>(() => {
    const a = Math.max(alpha, -10);
    const ar = (a * Math.PI) / 180;
    const az = (azimuth * Math.PI) / 180;
    const x = r * Math.cos(ar) * Math.sin(az);
    const z = -r * Math.cos(ar) * Math.cos(az);
    const y = r * Math.sin(ar);
    return [x, y, z];
  }, [alpha, azimuth]);

  const intensity = Math.max(0, Math.sin((alpha * Math.PI) / 180));

  const width = cols * PANEL_SPACING_X + 6;
  const depth = rows * PANEL_SPACING_Z + 6;

  return (
    <Canvas
      shadows
      camera={{ position: [22, 14, 22], fov: 45 }}
      gl={{ antialias: true, alpha: false }}
      dpr={[1, 2]}
      onPointerMissed={() => onSelect?.(null)}
    >
      <color attach="background" args={["#0d1224"]} />
      <fog attach="fog" args={["#0d1224", 35, 90]} />
      <Suspense fallback={null}>
        {alpha > -5 ? (
          <Sky
            distance={450000}
            sunPosition={sunPos as [number, number, number]}
            inclination={0.5}
            azimuth={0.25}
            mieCoefficient={0.005}
            mieDirectionalG={0.8}
            rayleigh={2 + (1 - intensity) * 4}
            turbidity={6}
          />
        ) : (
          <Stars radius={80} depth={50} count={3000} factor={4} fade speed={0.5} />
        )}
        <ambientLight intensity={0.25 + intensity * 0.15} color="#9bb0d4" />
        <hemisphereLight intensity={0.35} color="#d4bb88" groundColor="#1a2238" />
        <directionalLight
          position={sunPos}
          intensity={1.2 + intensity * 2.2}
          color="#ffd9a8"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-far={80}
          shadow-camera-left={-25}
          shadow-camera-right={25}
          shadow-camera-top={25}
          shadow-camera-bottom={-25}
        />
        <Sun position={sunPos} intensity={Math.max(0.1, intensity)} />
        <Ground width={width} depth={depth} />
        {/* Panels grid */}
        {Array.from({ length: rows }).map((_, r) =>
          Array.from({ length: cols }).map((_, c) => {
            const x = (c - (cols - 1) / 2) * PANEL_SPACING_X;
            const z = (r - (rows - 1) / 2) * PANEL_SPACING_Z;
            const isSel = selected?.row === r && selected?.col === c;
            const ov = overrides?.[`${r}-${c}`];
            return (
              <Panel
                key={`${r}-${c}`}
                tilt={ov ? ov.tilt : (tilts[r] ?? bestTilt)}
                azimuth={ov ? ov.azimuth : (azimuths?.[r] ?? bestAzimuth)}
                position={[x, 0, z]}
                selected={isSel}
                onClick={() => onSelect?.({ row: r, col: c })}
              />
            );
          })
        )}
        <OrbitControls
          enablePan
          maxPolarAngle={Math.PI / 2.05}
          minDistance={10}
          maxDistance={60}
          target={[0, 1, 0]}
        />
        {/* HUD label */}
        <Html position={[0, 0.1, depth / 2 + 2]} center distanceFactor={20}>
          <div className="px-3 py-1 rounded-full bg-background/70 backdrop-blur border border-border text-xs text-foreground font-mono whitespace-nowrap">
            α {alpha.toFixed(1)}° · γ {azimuth.toFixed(0)}°
          </div>
        </Html>
      </Suspense>
    </Canvas>
  );
}

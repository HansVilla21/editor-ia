// El estudio del kit, todo dentro de la escena 3D (así el bloom lo ve y el canvas no necesita nada detrás):
// - Luces: hemisférica + principal + contraluz de acento + un Environment de Lightformers (reflejos amplios y suaves sobre metal);
// - Telon: un telón que llena la pantalla y sigue a la lente: color de fondo de la marca, resplandor de acento, rejilla tenue que deriva;
// - Piso: un piso que se funde con el telón (sin línea de horizonte) con sombras de contacto vivas;
// - Polvo: motas de polvo en profundidad que derivan y titilan (paralaje real; el cuadro nunca queda del todo quieto);
// - SombraContacto: una sombra de contacto sobre CUALQUIER superficie, también verticales (regla 9: sombra donde hay contacto);
// - Efectos3D opcional (SMAA, bloom y profundidad de campo que funcionan bajo Remotion; el envoltorio
//   @react-three/postprocessing no renderiza nada: no se usa).
// Los colores salen de la marca de la pieza (useMarca). Todo se anima solo a partir del frame.
import React, {useLayoutEffect, useMemo, useRef} from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import {useThree} from "@react-three/fiber";
import {ContactShadows, Environment, Lightformer} from "@react-three/drei";
import * as THREE from "three";
import {rgba} from "../marca";
import {useMarca} from "../MarcaKit";
import {deriva} from "../vida";
import {Efectos3D, Efectos3DProps} from "./Efectos3D";

type V3 = [number, number, number];

const lienzo = (w: number, h: number, pintar: (g: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  pintar(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const azar = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const Luces: React.FC<{intensidad?: number}> = ({intensidad = 1}) => {
  const m = useMarca();
  return (
    <>
      <hemisphereLight args={["#DDE3FF", "#1A1F2B", 0.85 * intensidad]} />
      <ambientLight intensity={0.2 * intensidad} />
      <directionalLight position={[4, 8, 6]} intensity={2.2 * intensidad} />
      <directionalLight position={[-6, 4, -6]} intensity={1.3 * intensidad} color={m.accent} />
      <Environment resolution={256} frames={1}>
        <Lightformer intensity={2.2} position={[0, 7, 5]} scale={[14, 5, 1]} />
        <Lightformer intensity={1.1} position={[-9, 2, 0]} rotation={[0, Math.PI / 2, 0]} scale={[10, 3, 1]} color={m.accent} />
        <Lightformer intensity={0.8} position={[9, 3, 2]} rotation={[0, -Math.PI / 2, 0]} scale={[8, 3, 1]} />
        <Lightformer intensity={0.5} position={[0, 2, -9]} scale={[12, 2, 1]} color="#7C9BFF" />
      </Environment>
    </>
  );
};

const D = 60; // distancia del telón (la cámara `far` debe ser > 60)
export const Telon: React.FC<{fps: number}> = ({fps}) => {
  const frame = useCurrentFrame();
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const grupo = useRef<THREE.Group>(null);
  const m = useMarca();
  const glow = useMemo(
    () =>
      lienzo(540, 960, (g) => {
        g.fillStyle = m.ground;
        g.fillRect(0, 0, 540, 960);
        const r = g.createRadialGradient(270, 430, 0, 270, 430, 460);
        r.addColorStop(0, rgba(m.accentDeep, 0.3));
        r.addColorStop(0.5, rgba(m.accentDeep, 0.09));
        r.addColorStop(1, rgba(m.accentDeep, 0));
        g.fillStyle = r;
        g.fillRect(0, 0, 540, 960);
      }),
    [m],
  );
  const rejilla = useMemo(() => {
    const t = lienzo(64, 64, (g) => {
      g.clearRect(0, 0, 64, 64);
      g.fillStyle = "rgba(255,255,255,0.03)";
      g.fillRect(0, 0, 64, 2);
      g.fillRect(0, 0, 2, 64);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(18, 32);
    return t;
  }, []);
  rejilla.offset.set(0, ((frame / fps) * 0.07) % 1); // ≈ 4 px/s en pantalla
  const alto = 2 * D * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const ancho = alto * camera.aspect;
  // después del efecto de layout de Camara3D (los hermanos corren en orden): se coloca a D frente a la lente, mirándola
  useLayoutEffect(() => {
    const g = grupo.current;
    if (!g) return;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    g.position.copy(camera.position).addScaledVector(dir, D);
    g.quaternion.copy(camera.quaternion);
  });
  return (
    <group ref={grupo}>
      <mesh renderOrder={-2}>
        <planeGeometry args={[ancho * 1.3, alto * 1.3]} />
        <meshBasicMaterial map={glow} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.05]} renderOrder={-1}>
        <planeGeometry args={[ancho * 1.3, alto * 1.3]} />
        <meshBasicMaterial map={rejilla} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
};

export const Piso: React.FC<{centro?: V3; tam?: number; sombras?: boolean}> = ({centro = [0, 0, 0], tam = 26, sombras = true}) => {
  const m = useMarca();
  const tex = useMemo(
    () =>
      lienzo(512, 512, (g) => {
        const r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
        r.addColorStop(0, rgba(m.surface2, 1));
        r.addColorStop(0.45, rgba(m.surface, 0.85));
        r.addColorStop(1, rgba(m.ground, 0));
        g.fillStyle = r;
        g.fillRect(0, 0, 512, 512);
        g.strokeStyle = rgba(m.accent, 0.045); // una rejilla tenue en el piso: da perspectiva y paralaje a la vista
        g.lineWidth = 1.5;
        for (let i = 0; i <= 512; i += 512 / 26) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i, 512);
          g.moveTo(0, i);
          g.lineTo(512, i);
          g.stroke();
        }
      }),
    [m],
  );
  return (
    <group position={centro}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} renderOrder={0}>
        <planeGeometry args={[tam, tam]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      {sombras ? <ContactShadows position={[0, 0.001, 0]} scale={tam * 0.5} far={1.6} blur={2.4} opacity={0.7} resolution={1024} color="#000000" frames={Infinity} /> : null}
    </group>
  );
};

// el +y local de la cámara de ContactShadows llevado a la normal de la superficie (los objetos de ese lado proyectan sobre ella)
const GIRO: Record<string, V3> = {"+y": [0, 0, 0], "+x": [0, 0, -Math.PI / 2], "-x": [0, 0, Math.PI / 2], "+z": [Math.PI / 2, 0, 0], "-z": [-Math.PI / 2, 0, 0]};
/** Sombra de contacto sobre cualquier cara: se coloca SOBRE la cara, con la normal hacia afuera de la cara. */
export const SombraContacto: React.FC<{posicion: V3; normal?: "+y" | "+x" | "-x" | "+z" | "-z"; escala?: number | [number, number]; lejos?: number; opacidad?: number; blur?: number; color?: string}> = ({
  posicion,
  normal = "+y",
  escala = 2,
  lejos = 0.4,
  opacidad = 0.6,
  blur = 2.2,
  color = "#05070B",
}) => <ContactShadows position={posicion} rotation={GIRO[normal]} scale={escala} far={lejos} blur={blur} opacity={opacidad} resolution={512} color={color} frames={Infinity} />;

export const Polvo: React.FC<{n?: number; centro?: V3; radio?: number; fps: number}> = ({n = 700, centro = [0, 1, 0], radio = 9, fps}) => {
  const frame = useCurrentFrame();
  const m = useMarca();
  const s = frame / fps;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return g;
  }, [n]);
  const punto = useMemo(
    () =>
      lienzo(64, 64, (g) => {
        const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        r.addColorStop(0, "rgba(255,255,255,1)");
        r.addColorStop(0.35, "rgba(255,255,255,0.45)");
        r.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = r;
        g.fillRect(0, 0, 64, 64);
      }),
    [],
  );
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const col = geo.getAttribute("color") as THREE.BufferAttribute;
  const acento = new THREE.Color(m.accent);
  const blanco = new THREE.Color("#DCE3FF");
  const alto = radio * 0.7;
  for (let i = 0; i < n; i++) {
    const sube = (s * 0.05 * (0.4 + azar(i * 9.1))) % alto; // una subida lenta que da la vuelta
    const x = centro[0] + (azar(i * 3.1 + 1) - 0.5) * 2 * radio + 0.12 * deriva(s, i, 0.2);
    const y = centro[1] - alto / 2 + ((azar(i * 5.7 + 2) * alto + sube) % alto);
    const z = centro[2] + (azar(i * 7.3 + 3) - 0.5) * 2 * radio + 0.12 * deriva(s, i + 500, 0.17);
    pos.setXYZ(i, x, y, z);
    const brillo = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(s * (1.5 + 2.5 * azar(i * 2.3)) + i)); // titileo
    const c = (azar(i * 4.4) > 0.7 ? acento : blanco).clone().multiplyScalar(brillo);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  return (
    <points geometry={geo} renderOrder={1}>
      <pointsMaterial map={punto} size={0.07} sizeAttenuation vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </points>
  );
};

export type EstudioProps = {
  centro?: V3; // donde ocurre la acción (centro del piso, nube de polvo)
  piso?: boolean;
  telon?: boolean;
  polvo?: number | false;
  luces?: number; // multiplicador de luz
  efectos?: Efectos3DProps | false;
};
/** El estudio completo. Se coloca DESPUÉS de <Camara3D> dentro del ThreeCanvas. */
export const Estudio: React.FC<EstudioProps> = ({centro = [0, 0, 0], piso = true, telon = true, polvo = 1000, luces = 1, efectos = {smaa: true, bloom: {intensidad: 0.7, umbral: 0.82}}}) => {
  const {fps} = useVideoConfig();
  return (
    <>
      {efectos ? <Efectos3D {...efectos} /> : null}
      {telon ? <Telon fps={fps} /> : null}
      <Luces intensidad={luces} />
      {piso ? <Piso centro={centro} /> : null}
      {polvo ? <Polvo n={polvo} centro={[centro[0], centro[1] + 1.5, centro[2]]} fps={fps} /> : null}
    </>
  );
};

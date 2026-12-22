// El rig de camaraRig.ts aplicado a la cámara del ThreeCanvas. Se fija en un useLayoutEffect (debe correr antes del efecto
// pasivo de @remotion/three que dibuja el cuadro), así que <Camara3D> va PRIMERO dentro del canvas: los hermanos que van después
// (el telón del estudio, que sigue a la lente) leen la cámara ya colocada.
import React, {useLayoutEffect} from "react";
import {useCurrentFrame} from "remotion";
import {useThree} from "@react-three/fiber";
import * as THREE from "three";
import {aplicarPose, desenfoqueEn, poseEn, Rig} from "./camaraRig";

export const Camara3D: React.FC<{rig: Rig; near?: number; far?: number}> = ({rig, near = 0.05, far = 200}) => {
  const frame = useCurrentFrame();
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.near = near;
    camera.far = far;
    aplicarPose(camera, poseEn(frame, rig));
  }, [frame, camera, rig, near, far]);
  return null;
};

/** CSS solo para la capa 3D (se pasa a <ThreeCanvas style>): el desenfoque medido según la velocidad de la cámara. */
export const estiloDesenfoque = (frame: number, rig: Rig): React.CSSProperties => {
  const b = desenfoqueEn(frame, rig);
  return b > 0.05 ? {filter: `blur(${b.toFixed(2)}px)`} : {};
};

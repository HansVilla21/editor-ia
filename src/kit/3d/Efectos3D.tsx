// Efectos de cámara para escenas de @remotion/three usando `postprocessing` de pmndrs DIRECTAMENTE: su envoltorio de React
// (@react-three/postprocessing) no dibuja nada con el render cuadro a cuadro de Remotion (probado: cada efecto deja el canvas
// vacío), mientras que un compositor que renderiza desde useFrame(prioridad 1) sí funciona: ese callback solo dibuja, no anima
// nada. Efectos: profundidad de campo (bokeh), bloom sobre píxeles brillantes o emisivos y bordes SMAA.
import React, {useEffect, useMemo} from "react";
import {useFrame, useThree} from "@react-three/fiber";
import {BloomEffect, DepthOfFieldEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect} from "postprocessing";
import * as THREE from "three";

export type Efectos3DProps = {
  bloom?: {intensidad: number; umbral: number};
  dof?: {foco: number; rango: number; bokeh: number}; // foco/rango en unidades del mundo desde la cámara
  smaa?: boolean;
};

export const Efectos3D: React.FC<Efectos3DProps> = ({bloom, dof, smaa = true}) => {
  const {gl, scene, camera, size} = useThree();
  const {composer, dofFx} = useMemo(() => {
    const c = new EffectComposer(gl, {frameBufferType: THREE.HalfFloatType});
    c.addPass(new RenderPass(scene, camera));
    const fx = [];
    let d: DepthOfFieldEffect | null = null;
    if (dof) {
      d = new DepthOfFieldEffect(camera, {worldFocusDistance: dof.foco, worldFocusRange: dof.rango, bokehScale: dof.bokeh});
      fx.push(d);
    }
    if (bloom) fx.push(new BloomEffect({intensity: bloom.intensidad, luminanceThreshold: bloom.umbral, mipmapBlur: true}));
    if (smaa) fx.push(new SMAAEffect());
    if (fx.length) c.addPass(new EffectPass(camera, ...fx));
    return {composer: c, dofFx: d};
  }, [gl, scene, camera, bloom?.intensidad, bloom?.umbral, dof?.bokeh, smaa]);
  useEffect(() => composer.setSize(size.width, size.height), [composer, size.width, size.height]);
  useEffect(() => () => composer.dispose(), [composer]);
  // el foco puede seguir al frame (un cambio de foco), así que se fija en cada frame antes de dibujar
  if (dofFx && dof) {
    dofFx.cocMaterial.worldFocusDistance = dof.foco;
    dofFx.cocMaterial.worldFocusRange = dof.rango;
  }
  useFrame(() => composer.render(), 1);
  return null;
};

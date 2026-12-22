// Un marco de teléfono neutro (sin marca): borde metálico, bisel negro, isla dinámica, botones laterales, barra de estado, barra
// de inicio y un espacio para la pantalla con hijos en coordenadas de PANTALLA (0,0 = esquina superior izquierda del vidrio).
// La pantalla publica su marco del mundo mediante MarcoCtx, así que Boton / Deslizador / VentanaChat dentro de ella reaccionan
// a un cursor guionado en coordenadas del mundo.
// Micro-movimiento físico, no decorativo: el reflejo del vidrio se desliza cuando la cámara se mueve o gira (un reflejo real
// depende del punto de vista) y la lente de la isla destella.
// Regla de realismo 4: un teléfono que se está tocando no debe moverse solo; la vida viene de la cámara y de la herramienta.
import React from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import {useMarca} from "../MarcaKit";
import {deriva} from "../vida";
import {useCamara} from "./Camara2D";
import {aMundo, componer, Marco, MarcoCtx, Punto} from "./contacto";
import {SANS} from "./tipos";

export type DimsTelefono = {w: number; h: number; rx: number; bisel: number};
export const TEL: DimsTelefono = {w: 520, h: 1080, rx: 86, bisel: 14};

/** El marco del mundo y el tamaño de la pantalla de un teléfono cuyo CENTRO está en `pose`. */
export const pantallaDe = (pose: Marco, d: DimsTelefono = TEL) => ({
  marco: componer(pose, {x: -(d.w / 2 - d.bisel), y: -(d.h / 2 - d.bisel), rot: 0, k: 1}),
  w: d.w - 2 * d.bisel,
  h: d.h - 2 * d.bisel,
});
/** Un punto en coordenadas de pantalla → mundo (adónde apuntar el cursor). */
export const enPantalla = (pose: Marco, p: Punto, d: DimsTelefono = TEL) => aMundo(pantallaDe(pose, d).marco, p);

const Barra: React.FC<{hora: string; w: number; tinta: string}> = ({hora, w, tinta}) => (
  <div style={{position: "absolute", left: 0, top: 0, width: w, height: 62, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 44px 0", boxSizing: "border-box", fontFamily: SANS, fontWeight: 700, fontSize: 21, color: tinta, zIndex: 5}}>
    <span>{hora}</span>
    <svg width={86} height={20} viewBox="0 0 86 20">
      {[0, 1, 2, 3].map((i) => <rect key={i} x={i * 6} y={14 - i * 4} width={4} height={6 + i * 4} rx={1} fill={tinta} />)}
      <path d="M36 8a12 12 0 0 1 16 0l-2 2.4a9 9 0 0 0-12 0z M39.5 12a7 7 0 0 1 9 0l-4.5 5z" fill={tinta} />
      <rect x={58} y={3} width={24} height={14} rx={4} fill="none" stroke={tinta} strokeWidth={1.6} opacity={0.6} />
      <rect x={60.5} y={5.5} width={16} height={9} rx={2} fill={tinta} />
      <rect x={83} y={7.5} width={2} height={5} rx={1} fill={tinta} opacity={0.6} />
    </svg>
  </div>
);

export type TelefonoProps = {pose: Marco; dims?: DimsTelefono; fondo?: string; hora?: string; barra?: boolean; children?: React.ReactNode};

export const Telefono: React.FC<TelefonoProps> = ({pose, dims = TEL, fondo = "#0E121A", hora = "9:41", barra = true, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const m = useMarca();
  const c = useCamara();
  const {marco, w: sw, h: sh} = pantallaDe(pose, dims);
  const {w, h, rx, bisel} = dims;
  // la banda de reflejo se mueve contra el desplazamiento y el giro de la cámara
  const refl = 30 + ((c.x * 0.02 + c.y * 0.012 + c.r * 6) % 40);
  const brillo = 0.5 + 0.5 * Math.sin(frame / fps * 1.3 + deriva(frame / fps, 77, 0.2));
  const lado = (x: number, y: number, alto: number, der = false) => (
    <div style={{position: "absolute", left: der ? w + 1 : -7, top: y, width: 6, height: alto, borderRadius: der ? "0 3px 3px 0" : "3px 0 0 3px",
      background: "linear-gradient(90deg, #3A404C, #6B7380, #3A404C)", transform: `translateX(${x}px)`}} />
  );
  return (
    <div style={{position: "absolute", left: pose.x - w / 2, top: pose.y - h / 2, width: w, height: h, transformOrigin: "50% 50%", transform: `rotate(${pose.rot}deg) scale(${pose.k})`}}>
      {lado(0, 190, 46)}{lado(0, 270, 84)}{lado(0, 370, 84)}{lado(0, 250, 130, true)}
      {/* borde metálico y sombra suave sobre el lienzo */}
      <div style={{position: "absolute", inset: -4, borderRadius: rx + 4, background: "linear-gradient(135deg, #6B7380 0%, #2A2F38 35%, #4A5160 65%, #1F232B 100%)",
        boxShadow: "0 50px 110px rgba(0,0,0,0.55), 0 12px 30px rgba(0,0,0,0.4)"}} />
      <div style={{position: "absolute", inset: 0, borderRadius: rx, background: "#06070A"}} />
      <MarcoCtx.Provider value={marco}>
        <div style={{position: "absolute", left: bisel, top: bisel, width: sw, height: sh, borderRadius: rx - bisel, overflow: "hidden", background: fondo}}>
          {children}
          {barra ? <Barra hora={hora} w={sw} tinta={m.ink} /> : null}
          <div style={{position: "absolute", left: sw / 2 - 64, bottom: 12, width: 128, height: 6, borderRadius: 3, background: m.ink, opacity: 0.75}} />
          {/* reflejo del vidrio */}
          <div style={{position: "absolute", inset: 0, pointerEvents: "none",
            background: `linear-gradient(118deg, rgba(255,255,255,0) ${refl}%, rgba(255,255,255,0.055) ${refl + 6}%, rgba(255,255,255,0) ${refl + 18}%)`}} />
        </div>
      </MarcoCtx.Provider>
      {/* isla dinámica con su lente */}
      <div style={{position: "absolute", left: w / 2 - 62, top: bisel + 16, width: 124, height: 36, borderRadius: 18, background: "#020203"}}>
        <div style={{position: "absolute", right: 14, top: 11, width: 14, height: 14, borderRadius: 7, background: "radial-gradient(circle at 35% 35%, #3A4A7A, #0B1020 70%)"}}>
          <div style={{position: "absolute", left: 3, top: 3, width: 4, height: 4, borderRadius: 2, background: "#FFFFFF", opacity: 0.25 + 0.4 * brillo}} />
        </div>
      </div>
    </div>
  );
};

// Los controles de pantalla, reexportados para que una escena de teléfono importe todo desde aquí.
export {Boton, Deslizador, geometriaDeslizador, hundido} from "./Controles";

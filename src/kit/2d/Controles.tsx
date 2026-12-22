// Controles de pantalla que reaccionan SOLO donde y cuando el punto de contacto de la herramienta los toca (regla de realismo 12).
// Viven en las coordenadas locales de su padre (una pantalla de Telefono, una VentanaChat...) y leen el marco del mundo del padre
// desde MarcoCtx, así que el cursor se puede guionar en coordenadas del mundo y aun así acertarles con exactitud.
//  - Boton: se oscurece, se encoge 2 % y lanza una onda desde el punto de contacto.
//  - Deslizador: la perilla sigue a la yema mientras arrastra, se detiene en seco en el tope final con un pequeño rebote (reglas 2-3:
//    recorrido completo, nunca atraviesa el tope), se engancha al completarse y vuelve por resorte si se suelta a medias.
import React from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import {useMarca} from "../MarcaKit";
import {clamp01, curva, deriva, llegadaEase} from "../vida";
import {dentro, Rect, Toque, ToqueEn, toqueLocal, useMarco} from "./contacto";
import {Reaccion} from "./Reaccion";
import {SANS} from "./tipos";

export type BotonProps = {rect: Rect; toque?: Toque; color?: string; colorTexto?: string; tamTexto?: number; children?: React.ReactNode; style?: React.CSSProperties};

/** Cuánto se hunde un control (0…1) según un toque local: 4 frames al caer la yema dentro, 8 en salir tras soltar. */
export const hundido = (t: Toque | undefined, rc: Rect) => {
  if (!t || t.edad < 0 || !dentro(t.inicio, rc)) return 0;
  if (t.tocando) return dentro(t.punto, rc) ? llegadaEase(clamp01((t.desde + 1) / 4)) : 0;
  return 1 - curva(clamp01(t.suelta / 8));
};

export const Boton: React.FC<BotonProps> = ({rect, toque, color, colorTexto = "#FFFFFF", tamTexto = 34, children, style}) => {
  const m = useMarca();
  const marco = useMarco();
  const t = toque ? toqueLocal(toque, marco) : undefined;
  const k = hundido(t, rect);
  const r = rect.r ?? Math.min(rect.w, rect.h) / 2;
  const enBoton = t && t.edad >= 0 && dentro(t.inicio, rect) ? {...t, punto: {x: t.punto.x - rect.x, y: t.punto.y - rect.y}, inicio: {x: t.inicio.x - rect.x, y: t.inicio.y - rect.y}} : undefined;
  return (
    <div style={{position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderRadius: r, background: color ?? m.accentDeep, overflow: "hidden",
      transform: `scale(${1 - 0.02 * k})`, display: "flex", alignItems: "center", justifyContent: "center", color: colorTexto, fontFamily: SANS,
      fontWeight: 700, fontSize: tamTexto, letterSpacing: "-0.01em", boxShadow: `0 ${10 - 6 * k}px ${28 - 14 * k}px rgba(0,0,0,${0.35 - 0.15 * k})`, ...style}}>
      {children}
      <div style={{position: "absolute", inset: 0, background: "#000", opacity: 0.2 * k}} />
      {enBoton ? <Reaccion toque={enBoton} radio={Math.min(rect.w, rect.h) * 0.42} color="#FFFFFF" /> : null}
    </div>
  );
};

export type DeslizadorProps = {rect: Rect; toqueEn?: ToqueEn; texto?: string; textoHecho?: string; color?: string};

// geometría de la perilla dentro del riel (local al padre)
export const geometriaDeslizador = (rc: Rect) => {
  const pad = 7;
  const kr = rc.h / 2 - pad;
  const x0 = rc.x + pad + kr; // centro de la perilla en reposo
  return {pad, kr, x0, y: rc.y + rc.h / 2, recorrido: rc.w - 2 * pad - 2 * kr};
};

export const Deslizador: React.FC<DeslizadorProps> = ({rect, toqueEn, texto = "Deslizá para confirmar", textoHecho = "Confirmado", color: colorProp}) => {
  const m = useMarca();
  const color = colorProp ?? m.accentDeep;
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const marco = useMarco();
  const g = geometriaDeslizador(rect);
  const perilla = (x: number) => ({x: x - g.kr, y: g.y - g.kr, w: 2 * g.kr, h: 2 * g.kr, r: g.kr});
  // dónde quiere la yema la perilla en el frame f (sin limitar), si hay un arrastre que empezó sobre la perilla
  const empuje = (f: number) => {
    if (!toqueEn) return null;
    const t = toqueLocal(toqueEn(f), marco);
    if (!t.tocando || !dentro(t.inicio, perilla(g.x0), 6)) return null;
    return t.punto.x - t.inicio.x;
  };
  let pos = 0;
  let golpe = -1; // frames desde que la perilla golpeó el tope final
  let hecho = false;
  const ahora = empuje(frame);
  if (ahora !== null) {
    pos = Math.min(g.recorrido, Math.max(0, ahora));
    if (ahora >= g.recorrido) {
      let f = frame;
      while (f > frame - 600 && (empuje(f - 1) ?? -1) >= g.recorrido) f--;
      golpe = frame - f;
      hecho = true;
    }
  } else if (toqueEn) {
    const t = toqueLocal(toqueEn(frame), marco);
    if (t.suelta >= 0 && dentro(t.inicio, perilla(g.x0), 6)) {
      const fSuelta = frame - t.suelta - 1;
      const ultimo = empuje(fSuelta) ?? 0;
      if (ultimo >= g.recorrido) {
        hecho = true;
        pos = g.recorrido;
        let f = fSuelta;
        while (f > fSuelta - 600 && (empuje(f - 1) ?? -1) >= g.recorrido) f--;
        golpe = frame - f;
      } else pos = Math.max(0, ultimo) * (1 - curva(clamp01(t.suelta / (0.25 * fps)))); // vuelve por resorte
    }
  }
  // tope seco más un pequeño rebote amortiguado (≈4 % de la perilla) en el frame del golpe
  const rebote = golpe >= 0 ? -0.08 * g.kr * Math.exp(-golpe / 5) * Math.sin((golpe / 7) * Math.PI) : 0;
  const cx = g.x0 + pos + Math.min(0, rebote);
  const avance = pos / g.recorrido;
  const brillo = ((frame / fps) * 0.45) % 1.6 - 0.3; // el brillo del rótulo barre mientras espera
  const check = hecho ? llegadaEase(clamp01(golpe / 12)) : 0;
  return (
    <div style={{position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderRadius: rect.h / 2, background: m.surface2, boxShadow: `inset 0 0 0 2px ${m.line}`, overflow: "hidden", fontFamily: SANS}}>
      <div style={{position: "absolute", left: 0, top: 0, bottom: 0, width: cx - rect.x + g.kr, borderRadius: rect.h / 2, background: color, opacity: 0.25 + 0.75 * avance}} />
      <div style={{position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", paddingLeft: g.kr * 1.6, fontWeight: 600, fontSize: rect.h * 0.25, whiteSpace: "nowrap",
        color: m.inkSoft, opacity: hecho ? 0 : 1 - avance * 1.4,
        WebkitMaskImage: `linear-gradient(90deg, rgba(0,0,0,.55) ${(brillo - 0.2) * 100}%, #000 ${brillo * 100}%, rgba(0,0,0,.55) ${(brillo + 0.2) * 100}%)`}}>{texto}</div>
      <div style={{position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", paddingRight: g.kr * 1.6, fontWeight: 700, fontSize: rect.h * 0.32, color: "#FFFFFF", opacity: check}}>{textoHecho}</div>
      <div style={{position: "absolute", left: cx - rect.x - g.kr, top: g.pad, width: 2 * g.kr, height: 2 * g.kr, borderRadius: g.kr, background: "#FFFFFF",
        boxShadow: "0 6px 16px rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", transform: `rotate(${2 * deriva(frame / fps, 31, 0.3)}deg)`}}>
        <svg width={g.kr} height={g.kr} viewBox="0 0 24 24">
          {hecho ? <path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth={3.2} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={24} strokeDashoffset={24 * (1 - check)} />
            : <path d="M9 5l7 7-7 7" stroke={color} strokeWidth={3.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      </div>
    </div>
  );
};

// Una ventana de chat de IA genérica con el estilo oscuro de la marca (useMarca), distribuida como las apps que el público tiene a
// mano: encabezado con un chip de modelo (sin marca salvo que se pase `logo`), saludo, la pregunta tecleada letra por letra con un
// ritmo humano irregular, un botón de enviar que el CURSOR pulsa (el mensaje sale en el frame exacto en que la yema cae sobre el
// botón, regla 12), puntos de escritura, la respuesta emitida palabra por palabra y, opcionalmente, una pulsación larga sobre la
// respuesta: mientras la yema se mantiene (puede frotar ±7 px) crece un lavado bajo ella; a los 0,5 s la respuesta se eleva con
// una vibración háptica y se abre su menú.
import React from "react";
import {Img, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {rgba} from "../marca";
import {useMarca} from "../MarcaKit";
import {clamp01, curva, llegadaEase, temblor} from "../vida";
import {Asienta} from "./Camara2D";
import {componer, dentro, MarcoCtx, primerToque, ToqueEn, toqueLocal, useMarco} from "./contacto";
import {Boton} from "./Controles";
import {envolver, geometriaChat, horarioTecleo, palabras} from "./chatTexto";
import {Reaccion} from "./Reaccion";
import {MONO, SANS} from "./tipos";

export type VentanaChatProps = {
  x: number; y: number; w?: number; h?: number; // esquina superior izquierda en las coordenadas del padre (mundo o pantalla de teléfono)
  pregunta: string;
  respuesta: string; // admite **negrita**
  sEscribe: number; // segundo en que empieza a teclear
  cps?: number; // caracteres por segundo
  wps?: number; // palabras emitidas por segundo
  toqueEn?: ToqueEn; // el cursor (gestos.ts): enviar y la pulsación larga reaccionan a su contacto
  sEnvia?: number; // instante de envío alternativo cuando no hay cursor
  modelo?: string;
  logo?: string; // ruta bajo public/, p. ej. "logos/claude.svg"
  saludo?: string;
  mantener?: boolean; // menú de pulsación larga sobre la respuesta
};

const Icono: React.FC<{d: string; tam: number; color?: string; grosor?: number}> = ({d, tam, color, grosor = 2.2}) => {
  const m = useMarca();
  return <svg width={tam} height={tam} viewBox="0 0 24 24"><path d={d} stroke={color ?? m.inkSoft} strokeWidth={grosor} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
};

export const VentanaChat: React.FC<VentanaChatProps> = ({x, y, w = 880, h = 1180, pregunta, respuesta, sEscribe, cps = 17, wps = 12, toqueEn, sEnvia, modelo = "Asistente 4.5", logo, saludo = "¿En qué te ayudo?", mantener = true}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const m = useMarca();
  const s = frame / fps;
  const padre = useMarco();
  const marco = componer(padre, {x, y, rot: 0, k: 1});
  const g = geometriaChat(w, h, pregunta, respuesta);
  const {e, tam} = g;
  // ---- tecleo y luego el envío disparado por el toque
  const horas = horarioTecleo(pregunta, sEscribe, cps);
  const finTecleo = horas[horas.length - 1] ?? sEscribe;
  const fEnvio = toqueEn ? primerToque(toqueEn, marco, g.enviar, Math.floor(finTecleo * fps), frame) : sEnvia !== undefined && s >= sEnvia ? Math.round(sEnvia * fps) : -1;
  const enviado = fEnvio >= 0;
  const sEnvio = fEnvio / fps;
  const n = enviado ? 0 : horas.filter((t) => t <= s).length;
  const escrito = pregunta.slice(0, n);
  const tecleando = n > 0 && s - (horas[n - 1] ?? 0) < 0.4 && n < pregunta.length;
  const cursor = tecleando || Math.floor(s * 2) % 2 === 0 ? 1 : 0; // fijo mientras teclea, parpadea (1 Hz) mientras espera
  const lineasIn = envolver(palabras(escrito || " "), g.barra.w - 200 * e, tam);
  const altoBarra = 108 * e + Math.min(2, Math.max(0, lineasIn.lineas.length - 1)) * tam * 1.3;
  // ---- respuesta
  const pr = palabras(respuesta);
  const sResp = sEnvio + 1.0;
  const vistas = enviado ? Math.max(0, (s - sResp) * wps) : 0;
  const finStream = sResp + pr.length / wps;
  const transmitiendo = enviado && s < finStream;
  // ---- pulsación larga sobre la respuesta
  const t = toqueEn ? toqueLocal(toqueEn(frame), marco) : undefined;
  const enResp = mantener && t && t.edad >= 0 && s > finStream && dentro(t.inicio, g.respuesta, 10);
  const sostenido = enResp && t ? (t.tocando ? t.desde : t.edad - t.suelta) / fps : 0;
  const lavado = enResp ? clamp01(sostenido / 0.5) : 0;
  const fLevanta = enResp && t && sostenido >= 0.5 ? frame - (t.tocando ? t.desde : t.edad) + Math.round(0.5 * fps) : -1;
  const levanta = fLevanta >= 0 ? llegadaEase(clamp01((frame - fLevanta) / 9)) : 0;
  const zumbido = fLevanta >= 0 ? temblor(frame, [fLevanta], 1, 4, 3) : 0;
  const greet = 1 - curva(clamp01((s - sEnvio) / 0.25) * (enviado ? 1 : 0));
  return (
    <MarcoCtx.Provider value={marco}>
      <div style={{position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 34 * e, background: m.surface, boxShadow: `inset 0 0 0 ${2 * e}px ${m.line}, 0 40px 100px rgba(0,0,0,0.5)`, overflow: "hidden", fontFamily: SANS, color: m.ink}}>
        {/* encabezado */}
        <div style={{position: "absolute", left: 0, top: 0, width: w, height: g.cabecera, display: "flex", alignItems: "center", padding: `0 ${30 * e}px`, boxSizing: "border-box", gap: 18 * e, borderBottom: `${1.5 * e}px solid ${m.line}`}}>
          <Icono d="M4 8h16M4 16h10" tam={40 * e} />
          <div style={{display: "flex", alignItems: "center", gap: 12 * e, height: 56 * e, padding: `0 ${22 * e}px 0 ${14 * e}px`, borderRadius: 28 * e, background: m.surface2, boxShadow: `inset 0 0 0 ${1.5 * e}px ${m.line}`}}>
            {logo ? <Img src={staticFile(logo)} style={{width: 32 * e, height: 32 * e}} /> : <div style={{width: 26 * e, height: 26 * e, borderRadius: 8 * e, background: `linear-gradient(135deg, ${m.accentDeep}, ${m.accent})`}} />}
            <span style={{fontWeight: 700, fontSize: 28 * e}}>{modelo}</span>
            <Icono d="M7 10l5 5 5-5" tam={26 * e} />
          </div>
          <div style={{flex: 1}} />
          <Icono d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" tam={40 * e} />
        </div>
        {/* saludo (chat vacío) */}
        <div style={{position: "absolute", left: 0, right: 0, top: h * 0.38, textAlign: "center", fontWeight: 700, fontSize: 52 * e, letterSpacing: "-0.025em", opacity: greet, transform: `translateY(${-30 * e * (1 - greet)}px)`}}>{saludo}</div>
        {/* burbuja del usuario: sube desde la barra de entrada hasta su lugar */}
        {enviado ? (
          <div style={{position: "absolute", left: g.burbuja.x, top: g.burbuja.y, width: g.burbuja.w, height: g.burbuja.h, borderRadius: `${30 * e}px ${30 * e}px ${10 * e}px ${30 * e}px`, background: m.surface2,
            boxShadow: `inset 0 0 0 ${1.5 * e}px ${m.lineStrong}`, padding: `${26 * e}px ${32 * e}px`, boxSizing: "border-box", fontSize: tam, fontWeight: 500, lineHeight: 1.35,
            opacity: clamp01((s - sEnvio) / 0.08), transform: `translateY(${(g.barra.y - g.burbuja.y) * (1 - curva(clamp01((s - sEnvio) / 0.32)))}px)`}}>
            {g.lineasP.map((l, k) => <div key={k} style={{whiteSpace: "nowrap"}}>{palabras(pregunta).slice(l.desde, l.hasta).map((p) => p.t).join(" ")}</div>)}
          </div>
        ) : null}
        {/* asistente: avatar, puntos de escritura, respuesta emitida */}
        {enviado && s >= sEnvio + 0.3 ? (
          <div style={{position: "absolute", left: 30 * e, top: g.respuesta.y + 2 * e, width: 44 * e, height: 44 * e, borderRadius: 22 * e, background: `conic-gradient(from ${s * 40}deg, ${m.gradiente.join(", ")}, ${m.gradiente[0]})`,
            transform: `scale(${transmitiendo ? 1 + 0.06 * Math.sin(s * 9) : 1})`}} />
        ) : null}
        {enviado && s >= sEnvio + 0.3 && s < sResp ? (
          <div style={{position: "absolute", left: g.respuesta.x, top: g.respuesta.y + 14 * e, display: "flex", gap: 10 * e}}>
            {[0, 1, 2].map((i) => <div key={i} style={{width: 14 * e, height: 14 * e, borderRadius: 7 * e, background: m.inkSoft, transform: `translateY(${-10 * e * Math.max(0, Math.sin((s - sEnvio) * 2.2 * 2 * Math.PI - i * 0.7))}px)`}} />)}
          </div>
        ) : null}
        {vistas > 0 ? (
          <div style={{position: "absolute", left: g.respuesta.x - 12 * e, top: g.respuesta.y - 10 * e, width: g.respuesta.w + 24 * e, height: g.respuesta.h + 20 * e, borderRadius: 18 * e,
            background: rgba(m.accentDeep, 0.22 * lavado), boxShadow: levanta > 0 ? `0 ${24 * levanta}px ${60 * levanta}px rgba(0,0,0,0.5), inset 0 0 0 ${1.5 * e}px ${m.lineStrong}` : "none",
            transform: `translateX(${zumbido * 5 * e}px) scale(${1 + 0.025 * levanta})`, transformOrigin: "50% 50%"}}>
            <div style={{position: "absolute", left: 12 * e, top: 10 * e, fontSize: tam, lineHeight: 1.45, fontWeight: 500}}>
              {g.lineasR.map((l, k) => (
                <div key={k} style={{whiteSpace: "nowrap", height: tam * 1.45}}>
                  {pr.slice(l.desde, l.hasta).map((p, j) => {
                    const i = l.desde + j;
                    const o = clamp01(vistas - i);
                    return o > 0 ? <span key={j} style={{opacity: o, fontWeight: p.b ? 800 : 500, color: p.b ? "#FFFFFF" : m.ink}}>{(j ? " " : "") + p.t}</span> : null;
                  })}
                  {transmitiendo && Math.floor(vistas) >= l.desde && Math.floor(vistas) < l.hasta ? <span style={{display: "inline-block", width: 16 * e, height: 16 * e, borderRadius: 8 * e, marginLeft: 8 * e, background: m.ink, opacity: 0.5 + 0.5 * Math.sin(s * 14)}} /> : null}
                </div>
              ))}
            </div>
            {enResp && t ? <Reaccion toque={{...t, punto: {x: t.punto.x - g.respuesta.x + 12 * e, y: t.punto.y - g.respuesta.y + 10 * e}, inicio: {x: t.inicio.x - g.respuesta.x + 12 * e, y: t.inicio.y - g.respuesta.y + 10 * e}}} radio={44 * e} onda={false} /> : null}
          </div>
        ) : null}
        {/* menú de pulsación larga */}
        {fLevanta >= 0 ? (
          <div style={{position: "absolute", left: g.respuesta.x + 40 * e, top: g.respuesta.y + g.respuesta.h + 34 * e}}>
            <Asienta s={fLevanta / fps} px={24 * e}>
              <div style={{width: 360 * e, borderRadius: 24 * e, background: m.surface2, boxShadow: `inset 0 0 0 ${1.5 * e}px ${m.lineStrong}, 0 30px 70px rgba(0,0,0,0.55)`, overflow: "hidden"}}>
                {[["Copiar", "M8 8h11v11H8zM5 16V5h11"], ["Compartir", "M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"], ["Seleccionar", "M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3"]].map(([txt, d], i) => (
                  <div key={txt} style={{display: "flex", alignItems: "center", gap: 18 * e, padding: `${20 * e}px ${26 * e}px`, fontSize: 30 * e, fontWeight: 600, borderTop: i ? `${1.5 * e}px solid ${m.line}` : "none"}}>
                    <Icono d={d} tam={32 * e} color={m.ink} />{txt}
                  </div>
                ))}
              </div>
            </Asienta>
          </div>
        ) : null}
        {/* barra de entrada */}
        <div style={{position: "absolute", left: g.barra.x, top: g.barra.y + g.barra.h - altoBarra, width: g.barra.w, height: altoBarra, borderRadius: 54 * e, background: m.surface2, boxShadow: `inset 0 0 0 ${1.5 * e}px ${m.line}`}}>
          <div style={{position: "absolute", left: 26 * e, bottom: 30 * e}}><Icono d="M12 5v14M5 12h14" tam={46 * e} /></div>
          <div style={{position: "absolute", left: 96 * e, top: 30 * e, width: g.barra.w - 200 * e, fontSize: tam, lineHeight: 1.3, fontWeight: 500, color: escrito ? m.ink : m.inkFaint}}>
            {escrito ? lineasIn.lineas.map((l, k) => <div key={k} style={{whiteSpace: "nowrap"}}>{palabras(escrito).slice(l.desde, l.hasta).map((p) => p.t).join(" ")}{escrito.endsWith(" ") && k === lineasIn.lineas.length - 1 ? " " : ""}{k === lineasIn.lineas.length - 1 ? <span style={{display: "inline-block", width: 3 * e, height: tam * 1.1, marginLeft: 3 * e, verticalAlign: "-0.15em", background: m.accent, opacity: cursor}} /> : null}</div>)
              : <span>Escribí tu mensaje<span style={{display: "inline-block", width: 3 * e, height: tam * 1.1, marginLeft: 3 * e, verticalAlign: "-0.15em", background: m.accent, opacity: enviado ? 0 : cursor}} /></span>}
          </div>
        </div>
        <Boton rect={g.enviar} toque={t ? toqueEn?.(frame) : undefined} color={escrito || transmitiendo ? (transmitiendo ? m.ink : m.accentDeep) : m.lineStrong}>
          {transmitiendo ? <div style={{width: 24 * e, height: 24 * e, borderRadius: 5 * e, background: m.ground}} /> : <Icono d="M12 19V5M5 12l7-7 7 7" tam={40 * e} color="#FFFFFF" grosor={2.8} />}
        </Boton>
        <div style={{position: "absolute", right: 30 * e, top: g.cabecera + 14 * e, fontFamily: MONO, fontSize: 18 * e, color: m.inkFaint, opacity: transmitiendo ? 0.8 : 0}}>generando…</div>
      </div>
    </MarcoCtx.Provider>
  );
};

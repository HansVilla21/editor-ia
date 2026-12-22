// Qué paleta usa cada pieza del kit. Por defecto, la de la marca de la persona (PALETA_BASE) salvo que un
// ancestro diga otra:
//   <MarcaKit marca={{...PALETA_BASE, accent: "#E8543F"}}> ... </MarcaKit>
// Los componentes la leen con useMarca(); también cruza hacia adentro de <ThreeCanvas> (R3F puentea el contexto de React).
// Un color pasado como propiedad de una pieza gana siempre sobre la paleta.
import React, { createContext, useContext } from "react";
import { Paleta, paleta, PALETA_BASE } from "./marca";

const MarcaCtx = createContext<Paleta>(PALETA_BASE);

export const MarcaKit: React.FC<{ marca: Paleta; children: React.ReactNode }> = ({ marca, children }) => (
  <MarcaCtx.Provider value={paleta(marca)}>{children}</MarcaCtx.Provider>
);

export const useMarca = () => useContext(MarcaCtx);

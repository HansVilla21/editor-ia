/**
 * Elige la escena según su tipo. Para un tipo nuevo se agrega acá su rama y su forma en tipos.ts:
 * los objetos de cada video se crean para ese video, no se reutilizan de uno a otro.
 */
import React from "react";
import { Cifra } from "./Cifra";
import { Tarjetas } from "./Tarjetas";
import { Titular } from "./Titular";
import type { Escena } from "../tipos";

export const EscenaDelTipo: React.FC<{ escena: Escena }> = ({ escena }) => {
  switch (escena.tipo) {
    case "titular":
      return <Titular escena={escena} />;
    case "tarjetas":
      return <Tarjetas escena={escena} />;
    case "cifra":
      return <Cifra escena={escena} />;
  }
};

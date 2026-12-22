// La mitad 2D del kit de piezas vivas: se importa todo desde acá.
export { MarcaKit, useMarca } from "../MarcaKit";
export { paleta, rgba, mezclar, PALETA_BASE } from "../marca";
export type { Paleta } from "../marca";
export * from "./contacto";
export * from "./gestos";
export { Reaccion, useIdSvg } from "./Reaccion";
export { Telefono, TEL, pantallaDe, enPantalla } from "./Telefono";
export { Boton, Deslizador, geometriaDeslizador, hundido } from "./Controles";
export { VentanaChat } from "./VentanaChat";
export { geometriaChat } from "./chatTexto";
export { Camara2D, Cercano, Asienta, asienta, camaraEn, aPantalla, useCamara } from "./Camara2D";
export type { Cam, Vuelo, DerivaCam } from "./Camara2D";
export { Fondo } from "./Fondo";
export { SANS, MONO } from "./tipos";

/**
 * Antialias solo en pantallas de densidad normal: en las de alta densidad no se nota y cuesta caro.
 * El tope de densidad baja en equipos con pocos núcleos (celulares de gama baja).
 */
export function opcionesRender() {
  const dpr = window.devicePixelRatio || 1, nucleos = navigator.hardwareConcurrency || 4;
  return { antialias: dpr < 2, dpr: Math.min(dpr, nucleos <= 4 ? 1.5 : 1.75) };
}

/**
 * Densidad para un lienzo de w×h: hasta ≈2,1 millones de píxeles dibujados por cuadro.
 * Un escenario de 1100×800 a densidad 1,75 eran 2,7 millones; en pantallas grandes no se distingue.
 */
export function densidadPara(w: number, h: number) {
  const tope = opcionesRender().dpr, presupuesto = 2_100_000;
  return Math.max(1, Math.min(tope, Math.sqrt(presupuesto / Math.max(1, w * h))));
}

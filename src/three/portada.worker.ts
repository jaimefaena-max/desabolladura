import { crearEscena, type Config, type Mando, type Medida } from './portadaMotor';

/** Hilo aparte de los autos de la portada. «sinInicio» = aquí no hay WebGL: se intenta en la página. */
export type Orden =
  | { t: 'crear'; id: number; canvas: OffscreenCanvas; cfg: Config; medida: Medida }
  | { [K in keyof Mando]: { t: K; id: number; v: Parameters<Mando[K]>[0] } }[keyof Mando];

// Tipado mínimo del Worker: la librería «webworker» de TypeScript choca con la del DOM del resto de la app.
const ctx = self as unknown as { onmessage: ((e: MessageEvent<Orden>) => void) | null; postMessage(m: unknown): void };
const escenas = new Map<number, Mando>();

ctx.onmessage = ({ data: m }) => {
  if (m.t === 'crear') {
    try { escenas.set(m.id, crearEscena(m.canvas, m.cfg, m.medida, a => ctx.postMessage({ id: m.id, ...a }))); }
    catch { ctx.postMessage({ id: m.id, t: 'sinInicio' }); }
    return;
  }
  (escenas.get(m.id)?.[m.t] as ((v: unknown) => void) | undefined)?.(m.v);
  if (m.t === 'fin') escenas.delete(m.id);
};

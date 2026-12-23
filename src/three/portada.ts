import type { Aviso, Config, Mando, Medida } from './portadaMotor';
import type { Orden } from './portada.worker';
import { densidadPara } from './densidad';

/**
 * Lado de la página de los autos de la portada: pone el lienzo, escucha el dedo y le avisa al motor,
 * que vive en un hilo aparte. Un solo hilo para los dos autos.
 */
let hilo: Worker | null = null, n = 0;
const oyentes = new Map<number, (a: Aviso | { t: 'sinInicio' }) => void>();

function abrirHilo() {
  if (hilo) return hilo;
  hilo = new Worker(new URL('./portada.worker.ts', import.meta.url), { type: 'module' });
  hilo.onmessage = (e: MessageEvent<{ id: number } & (Aviso | { t: 'sinInicio' })>) => oyentes.get(e.data.id)?.(e.data);
  hilo.onerror = () => { cerrarHilo(); [...oyentes.values()].forEach(f => f({ t: 'sinInicio' })); };
  return hilo;
}
function cerrarHilo() { hilo?.terminate(); hilo = null; }

const hayHilo = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;

export function montarAuto(el: HTMLElement, cfg: Config, avisar: (a: Aviso) => void, alGirar?: () => void) {
  const id = ++n;
  let vivo = true, lienzo: HTMLCanvasElement, mando: Mando | null = null, visible = true, estados: Parameters<Mando['estados']>[0] = {};
  const medida = (): Medida => { const w = el.clientWidth || 1, h = el.clientHeight || 1; return { w, h, dpr: densidadPara(w, h) }; };
  const poner = () => { lienzo?.remove(); lienzo = document.createElement('canvas'); lienzo.setAttribute('aria-hidden', 'true'); el.appendChild(lienzo); };
  const alDia = () => { mando?.estados(estados); mando?.ver(visible); };

  const enPagina = async () => {
    oyentes.delete(id); mando = null;
    if (!vivo) return;
    try {
      const { crearEscena } = await import('./portadaMotor');
      if (!vivo) return;
      poner();
      mando = crearEscena(lienzo, cfg, medida(), a => { if (vivo) avisar(a); });
      alDia();
    } catch { if (vivo) avisar({ t: 'fallo' }); }
  };
  const enHilo = () => {
    poner();
    const w = abrirHilo(), canvas = lienzo.transferControlToOffscreen();
    const enviar = (m: Orden, tr: Transferable[] = []) => w.postMessage(m, tr);
    oyentes.set(id, a => { if (a.t === 'sinInicio') void enPagina(); else if (vivo) avisar(a); });
    enviar({ t: 'crear', id, canvas, cfg, medida: medida() }, [canvas]);
    mando = {
      medir: v => enviar({ t: 'medir', id, v }), ver: v => enviar({ t: 'ver', id, v }), estados: v => enviar({ t: 'estados', id, v }),
      girar: v => enviar({ t: 'girar', id, v }), agarrar: v => enviar({ t: 'agarrar', id, v }),
      fin() { enviar({ t: 'fin', id, v: undefined }); oyentes.delete(id); },
    };
    alDia();
  };
  if (hayHilo()) { try { enHilo(); } catch { void enPagina(); } } else void enPagina();

  // En el celular, deslizar vertical sigue bajando la página; horizontal gira el auto.
  el.style.touchAction = 'pan-y';
  let dedo: { x: number; y: number } | null = null;
  const baja = (e: PointerEvent) => { if (!e.isPrimary || e.button) return; dedo = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); mando?.agarrar(true); alGirar?.(); };
  const mueve = (e: PointerEvent) => { if (!dedo || !e.isPrimary) return; mando?.girar({ x: e.clientX - dedo.x, y: e.clientY - dedo.y }); dedo = { x: e.clientX, y: e.clientY }; };
  const sube = (e: PointerEvent) => { if (!dedo || !e.isPrimary) return; dedo = null; mando?.agarrar(false); };
  el.addEventListener('pointerdown', baja); el.addEventListener('pointermove', mueve);
  el.addEventListener('pointerup', sube); el.addEventListener('pointercancel', sube);

  let previa = JSON.stringify(medida());
  const ro = new ResizeObserver(() => { const m = medida(), k = JSON.stringify(m); if (k !== previa) { previa = k; mando?.medir(m); } });
  ro.observe(el);
  // Fuera de pantalla no se dibuja: ahorra batería en el celular.
  const io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; mando?.ver(visible); });
  io.observe(el);

  return {
    estados(e: typeof estados) { estados = e; mando?.estados(e); },
    fin() {
      vivo = false; ro.disconnect(); io.disconnect();
      el.removeEventListener('pointerdown', baja); el.removeEventListener('pointermove', mueve);
      el.removeEventListener('pointerup', sube); el.removeEventListener('pointercancel', sube);
      mando?.fin(); lienzo?.remove();
    },
  };
}

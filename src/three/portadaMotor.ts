import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Carroceria, EstadoPieza, PiezaId } from '../lib/types';
import { buildCar, paintFor } from './carModel';
import { coloresTrabajo, encuadre } from './escena';
import { makeEnv, makeFloor } from './studio';

/**
 * Motor de los dos autos de la portada. Corre en un hilo aparte (portada.worker.ts): construir un auto,
 * preparar la luz y compilar los shaders trababa la página casi 2 s en un celular lento. Si el navegador
 * no lo permite, corre igual en la página. No usa React ni DOM.
 */
export type Fase = 'reparado' | 'pendiente' | 'proceso';
type Estados = Partial<Record<PiezaId, EstadoPieza>>;
type Pintura = Pick<THREE.MeshPhysicalMaterial, 'color' | 'emissive' | 'metalness' | 'roughness' | 'clearcoat'>;

/** Historia del capot en el auto principal: duración de cada fase en segundos, en orden. */
const GUION: { fase: Fase; s: number }[] = [
  { fase: 'reparado', s: 3.2 }, { fase: 'pendiente', s: 3.4 }, { fase: 'proceso', s: 3 }, { fase: 'reparado', s: 2.4 },
];
const ESTADO: Record<Fase, EstadoPieza> = { reparado: 'listo', pendiente: 'pendiente', proceso: 'proceso' };
const TOTAL = GUION.reduce((a, g) => a + g.s, 0);

export interface Config {
  carroceria: Carroceria; color: string; acento: string;
  /** Ángulo inicial de cámara en grados, 0 = lateral derecho. */
  angulo: number;
  /** Auto principal: gira solo y cuenta la historia del capot. Sin esto, las piezas siguen a «estados». */
  principal: boolean;
  /** Opción «reducir movimiento»: no gira solo y el color cambia de una vez. */
  quieto: boolean;
}
export interface Medida { w: number; h: number; dpr: number }
export type Aviso = { t: 'listo' } | { t: 'fallo' } | { t: 'fase'; fase: Fase };
export interface Mando {
  medir(m: Medida): void;
  ver(v: boolean): void;
  estados(e: Estados): void;
  /** Arrastre en píxeles. */
  girar(d: { x: number; y: number }): void;
  agarrar(v: boolean): void;
  fin(): void;
}

/** Une las mallas del mismo material: muchas menos llamadas de dibujo por cuadro. */
function unir(auto: THREE.Group) {
  auto.updateMatrixWorld(true);
  const porMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  auto.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld);
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    const mat = o.material as THREE.Material;
    porMaterial.set(mat, [...(porMaterial.get(mat) ?? []), g]);
  });
  return [...porMaterial].map(([mat, gs]) => {
    const m = new THREE.Mesh(mergeGeometries(gs), mat);
    gs.forEach(g => g.dispose());
    return m;
  });
}

/** Lanza si no hay WebGL. */
export function crearEscena(lienzo: HTMLCanvasElement | OffscreenCanvas, o: Config, medida: Medida, avisar: (a: Aviso) => void): Mando {
  // Con suavizado siempre: sin él, las juntas entre piezas se ven punteadas en el celular.
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.principal ? 1.1 : 1.05;
  let vivo = true;
  // iOS y Android sueltan el contexto 3D con poca memoria: se avisa en vez de quedar en negro.
  const perdido = (e: Event) => { e.preventDefault(); if (vivo) avisar({ t: 'fallo' }); };
  (lienzo as EventTarget).addEventListener('webglcontextlost', perdido);

  const scene = new THREE.Scene();
  const env = makeEnv(renderer);
  scene.environment = env.texture;
  const cam = new THREE.PerspectiveCamera(o.principal ? 26 : 30, 1, .1, 80);
  const auto = buildCar(o.carroceria, o.color), { largo, alto } = auto;
  const mallas = unir(auto.group);
  const piso = makeFloor(largo);
  // Sombra un poco más angosta: con el auto grande, el piso completo se salía del lienzo y se cortaba.
  if (o.principal) piso.scale.set(.82, .9, 1);
  scene.add(piso, ...mallas);

  /* ---------- Cámara: ángulo base más lo que la persona giró ---------- */
  const objetivo = new THREE.Vector3(0, alto * (o.principal ? .42 : .43), 0), esfera = new THREE.Spherical(), vec = new THREE.Vector3();
  const [polMin, polMax] = o.principal ? [Math.PI * .3, Math.PI * .49] : [Math.PI * .12, Math.PI * .495];
  let h = 1, polBase = 1, girarSolo = o.principal && !o.quieto, agarrado = false, densidadFija = 0;
  const giro = { az: 0, pol: 0 }, meta = { az: 0, pol: 0 };
  const medir = (m: Medida) => {
    medida = m; h = m.h;
    const aspecto = m.w / m.h;
    renderer.setPixelRatio(densidadFija || m.dpr);
    renderer.setSize(m.w, m.h, false);
    cam.aspect = aspecto; cam.updateProjectionMatrix();
    if (o.principal) {
      // El largo del auto cabe completo, con aire alrededor.
      const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      const d = Math.max((largo * .6) / (t * aspecto), (alto * 1.15) / t), a = THREE.MathUtils.degToRad(o.angulo);
      cam.position.set(Math.sin(a) * d, alto * .55 + d * .16, Math.cos(a) * d);
    } else encuadre(cam, auto, o.angulo, aspecto);
    esfera.setFromVector3(vec.copy(cam.position).sub(objetivo));
    polBase = esfera.phi;
  };
  const azBase = THREE.MathUtils.degToRad(o.angulo);
  const apuntar = () => {
    esfera.theta = azBase + giro.az; esfera.phi = polBase + giro.pol;
    cam.position.setFromSpherical(esfera).add(objetivo);
    cam.lookAt(objetivo);
  };

  /* ---------- Pintura: cada pieza se acerca al color de su estado ---------- */
  const base = paintFor(o.color), c = coloresTrabajo(o.acento), negro = new THREE.Color(0);
  const META: Record<EstadoPieza, Pintura> = {
    listo: { color: base.color, metalness: base.metalness, roughness: base.roughness, clearcoat: base.clearcoat, emissive: negro },
    pendiente: { color: c.dano, emissive: c.dano.clone().multiplyScalar(.28), metalness: .05, roughness: .5, clearcoat: .3 },
    proceso: { color: c.proceso, emissive: negro, metalness: 0, roughness: .8, clearcoat: 0 },
  };
  let estados: Estados = {};
  const pintar = (k: number) => {
    let falta = false;
    auto.piezas.forEach(({ mat }, id) => {
      const m = META[estados[id] ?? 'listo'];
      const d = Math.abs(m.color.r - mat.color.r) + Math.abs(m.color.g - mat.color.g) + Math.abs(m.color.b - mat.color.b) + Math.abs(m.roughness - mat.roughness);
      const f = d < .004 ? 1 : k;
      if (f < 1) falta = true;
      mat.color.lerp(m.color, f); mat.emissive.lerp(m.emissive, f);
      for (const p of ['metalness', 'roughness', 'clearcoat'] as const) mat[p] += (m[p] - mat[p]) * f;
    });
    return falta;
  };

  /* ---------- Reloj: solo se dibuja si algo cambia ---------- */
  let raf = 0, espera: ReturnType<typeof setTimeout> | undefined, visible = true, listo = false, primera = true, sucio = true, previo = 0, lentos = 0, t0 = 0;
  let faseActual: Fase | null = null;
  const faseEn = (s: number) => {
    let r = s % TOTAL;
    for (const g of GUION) { if (r < g.s) return { fase: g.fase, queda: g.s - r }; r -= g.s; }
    return { fase: 'reparado' as Fase, queda: .1 };
  };
  function cuadro(ahora: number) {
    raf = 0;
    if (!vivo) return;
    // previo = 0: venía de reposo, ese intervalo no dice nada del equipo.
    const dt = previo && ahora - previo < 1000 ? ahora - previo : 0, paso = Math.min(dt || 1000 / 60, 100);
    // Equipos lentos: se apaga el giro solo y se baja la resolución (se sigue girando con el dedo).
    if (dt > 45 && ++lentos > 12 && !densidadFija) { girarSolo = false; densidadFija = 1; medir(medida); }
    let queda = 0;
    if (o.principal) {
      const f = faseEn((ahora - t0) / 1000);
      queda = f.queda;
      if (f.fase !== faseActual) { faseActual = f.fase; estados = { capot: ESTADO[f.fase] }; avisar({ t: 'fase', fase: f.fase }); }
    }
    if (girarSolo && !agarrado) meta.az -= paso * .0001466;   // una vuelta cada 43 s
    const k = 1 - Math.exp(-paso / 140), da = meta.az - giro.az, dp = meta.pol - giro.pol, movido = Math.abs(da) + Math.abs(dp) > .0004;
    giro.az += da * k; giro.pol += dp * k;
    const pintando = pintar(o.quieto || primera ? 1 : 1 - Math.exp(-paso / 200));
    if (sucio || movido || pintando || girarSolo) { apuntar(); renderer.render(scene, cam); sucio = false; }
    if (primera) { primera = false; avisar({ t: 'listo' }); }
    const sigue = movido || pintando || (girarSolo && !agarrado);
    previo = sigue ? ahora : 0;
    if (!visible) return;
    if (sigue) raf = requestAnimationFrame(cuadro);
    // En reposo solo falta el próximo cambio de fase: se despierta justo en ese momento.
    else if (o.principal) espera = setTimeout(pedir, Math.max(50, queda * 1000 + 10));
  }
  function pedir() { clearTimeout(espera); if (!raf && visible && listo && vivo) raf = requestAnimationFrame(cuadro); }
  const redibujar = () => { sucio = true; pedir(); };

  medir(medida);
  apuntar();
  pintar(1);
  // Prepara los shaders sin bloquear, si el navegador lo permite, antes del primer cuadro.
  void renderer.compileAsync(scene, cam).catch(() => undefined).then(() => { listo = true; t0 = performance.now(); pedir(); });

  return {
    medir(m) { medir(m); redibujar(); },
    ver(v) { visible = v; if (v) redibujar(); else { cancelAnimationFrame(raf); raf = 0; previo = 0; clearTimeout(espera); } },
    estados(e) { if (!o.principal) { estados = e; redibujar(); } },
    girar({ x, y }) {
      meta.az -= (2 * Math.PI * x) / h;
      meta.pol = THREE.MathUtils.clamp(polBase + meta.pol - (2 * Math.PI * y) / h, polMin, polMax) - polBase;
      pedir();
    },
    agarrar(v) { agarrado = v; pedir(); },
    fin() {
      vivo = false;
      cancelAnimationFrame(raf); clearTimeout(espera);
      (lienzo as EventTarget).removeEventListener('webglcontextlost', perdido);
      mallas.forEach(m => m.geometry.dispose()); auto.dispose(); env.dispose();
      const mat = piso.material as THREE.MeshBasicMaterial;
      piso.geometry.dispose(); mat.map?.dispose(); mat.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}

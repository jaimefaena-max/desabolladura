import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { densidadPara, liberarPiso, makeEnv, makeFloor, opcionesRender } from './studio';
import { buildCar, paintFor } from './carModel';
import { coloresTrabajo } from './escena';

/**
 * Auto de la portada: un modelo de estudio que gira y cuenta la historia del producto en bucle.
 * El capot pasa por «por reparar» (color del taller), «en trabajo» (el mismo color atenuado)
 * y «reparado» (pintura con barniz), igual que las piezas dentro de la app.
 *
 * Se gira con el dedo o el mouse; solo, gira despacio.
 *
 * Es el mismo auto por piezas de la app (carModel.ts): no se descarga ningún modelo.
 * La foto fija es public/portada/auto-portada.webp; si cambian color, ángulo o encuadre, hay que rehacerla.
 */

export type Fase = 'reparado' | 'pendiente' | 'proceso';
/** Duración de cada fase en segundos, en orden. */
export const GUION: { fase: Fase; s: number }[] = [
  { fase: 'reparado', s: 3.2 }, { fase: 'pendiente', s: 3.4 }, { fase: 'proceso', s: 3 }, { fase: 'reparado', s: 2.4 },
];

interface Props {
  acento: string;
  /** Se llama una vez cuando el primer cuadro está dibujado (para retirar el póster). */
  onListo: () => void;
  onFase: (f: Fase) => void;
  onError: () => void;
  /** El visitante tomó el auto con el dedo o el mouse (para ocultar la indicación). */
  onGirar?: () => void;
  /** Sin giro solo (opción «reducir movimiento»): se gira con la mano y el capot igual cambia de color. */
  quieto?: boolean;
  /** Ángulo fijo de cámara (grados) cuando está quieto o para la foto del póster. */
  angulo?: number;
}

/** El SUV blanco de la orden 1045 de la demo, que muestra la tarjeta «en vivo». */
const COLOR = '#e9eaec';
type Pintura = Pick<THREE.MeshPhysicalMaterial, 'color' | 'emissive' | 'metalness' | 'roughness' | 'clearcoat'>;

/** Une las mallas del mismo material: el auto gira sin parar y así son muchas menos llamadas de dibujo. */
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

export default function HeroAuto({ acento, onListo, onFase, onError, onGirar, quieto = false, angulo = 38 }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const cb = useRef({ onListo, onFase, onError, onGirar });
  cb.current = { onListo, onFase, onError, onGirar };

  useEffect(() => {
    const el = host.current!;
    let vivo = true;
    let renderer: THREE.WebGLRenderer;
    // Con suavizado siempre: sin él, las juntas entre piezas se ven punteadas en el celular.
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    } catch { cb.current.onError(); return; }
    renderer.setPixelRatio(opcionesRender().dpr);
    // iOS y Android sueltan el contexto 3D con poca memoria: se vuelve a la foto en vez de quedar en negro.
    const perdido = (e: Event) => { e.preventDefault(); if (vivo) cb.current.onError(); };
    renderer.domElement.addEventListener('webglcontextlost', perdido);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    el.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('aria-label', 'SUV blanco; se puede girar. El capot se marca por reparar, pasa a trabajo y queda reparado');

    const scene = new THREE.Scene();
    const env = makeEnv(renderer);
    scene.environment = env.texture;
    const cam = new THREE.PerspectiveCamera(26, 1, .1, 80);
    // Girar con el dedo o el mouse. Sin zoom ni arrastre lateral: la rueda y el dedo siguen haciendo scroll.
    const controles = new OrbitControls(cam, renderer.domElement);
    controles.enableZoom = false; controles.enablePan = false; controles.enableDamping = true; controles.dampingFactor = .08;
    controles.minPolarAngle = Math.PI * .3; controles.maxPolarAngle = Math.PI * .49;
    controles.autoRotate = !quieto; controles.autoRotateSpeed = 1.4;
    controles.addEventListener('start', () => cb.current.onGirar?.());
    // En el celular, deslizar vertical sigue bajando la página; horizontal gira el auto.
    renderer.domElement.style.touchAction = 'pan-y';
    const grupo = new THREE.Group();
    scene.add(grupo);

    let raf = 0, visible = true, t0 = performance.now(), primera = true, largo = 4.7, alto = 1.3;
    const geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [];

    let densidadFija = 0;
    const ajustar = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      renderer.setPixelRatio(densidadFija || densidadPara(w, h));
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      // Encuadre: el largo del auto cabe completo, con aire alrededor.
      const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      const d = Math.max((largo * .6) / (t * cam.aspect), (alto * 1.15) / t);
      cam.updateProjectionMatrix();
      // Conserva el ángulo actual y solo ajusta la distancia.
      const objetivo = controles.target, dir = cam.position.clone().sub(objetivo);
      if (dir.lengthSq() > 0) cam.position.copy(objetivo).add(dir.setLength(d));
      cam.userData.d = d;
    };
    const camara = (grados: number) => {
      const a = THREE.MathUtils.degToRad(grados), d = cam.userData.d as number;
      controles.target.set(0, alto * .42, 0);
      cam.position.set(Math.sin(a) * d, alto * .55 + d * .16, Math.cos(a) * d);
      controles.update();
    };

    const base = paintFor(COLOR), c = coloresTrabajo(acento), negro = new THREE.Color(0);
    const META: Record<Fase, Pintura> = {
      reparado: { ...base, emissive: negro },
      pendiente: { color: c.dano, emissive: c.dano.clone().multiplyScalar(.28), metalness: .05, roughness: .5, clearcoat: .3 },
      proceso: { color: c.proceso, emissive: negro, metalness: 0, roughness: .8, clearcoat: 0 },
    };
    let capot: THREE.MeshPhysicalMaterial;
    const respiro = () => new Promise<void>(ok => { setTimeout(ok); });

    (async () => {
      await respiro();
      if (!vivo) return;
      const auto = buildCar('suv', COLOR);
      mats.push({ dispose: () => auto.dispose() } as THREE.Material);
      largo = auto.largo; alto = auto.alto;
      capot = auto.piezas.get('capot')!.mat;
      await respiro();   // construir y unir en dos tareas: la página responde entre medio
      if (!vivo) { auto.dispose(); return; }
      for (const m of unir(auto.group)) { geos.push(m.geometry); grupo.add(m); }
      const piso = makeFloor(largo);
      // Sombra un poco más angosta: con el auto grande, el piso completo se salía del lienzo y se cortaba.
      piso.scale.set(.82, .9, 1);
      scene.add(piso);
      mats.push({ dispose: () => liberarPiso(piso) } as THREE.Material);
      ajustar();
      camara(angulo);
      // Prepara los shaders sin bloquear (si el navegador lo permite) antes del primer cuadro: eran ≈270 ms de traba.
      return renderer.compileAsync(scene, cam).catch(() => undefined).then(() => {
        if (!vivo) return;
        t0 = performance.now();
        pedir();
      });
    })().catch(() => { if (vivo) cb.current.onError(); });

    // Guion: el color del capot sigue a la fase con una transición suave.
    const total = GUION.reduce((a, g) => a + g.s, 0);
    let faseActual: Fase | null = null;
    const fase = (s: number) => {
      let r = s % total;
      for (const g of GUION) { if (r < g.s) return g.fase; r -= g.s; }
      return 'reparado' as Fase;
    };

    // Equipos lentos: si los cuadros tardan, se apaga el giro solo y se baja la resolución
    // antes de que la página se trabe (el auto se sigue girando con el dedo).
    let lentos = 0, previo = 0, sucio = true, espera = 0;
    function medir(ahora: number) {
      const dt = ahora - previo;
      previo = ahora;
      if (dt > 45 && (dt < 1000 || !document.hidden)) lentos++;
      if (lentos > 12 && controles.autoRotate) { controles.autoRotate = false; densidadFija = 1; ajustar(); sucio = true; }
    }
    const proximoCambio = (s: number) => {
      let r = s % total;
      for (const g of GUION) { if (r < g.s) return g.s - r + .01; r -= g.s; }
      return .1;
    };

    function cuadro(ahora: number) {
      raf = 0;
      if (!vivo) return;
      medir(ahora);
      const s = (ahora - t0) / 1000;
      const movido = controles.update();
      const f = fase(s);
      if (f !== faseActual) { faseActual = f; cb.current.onFase(f); sucio = true; }
      // Sin movimiento, el color cambia de una vez; con movimiento, se funde.
      const k = quieto ? 1 : .08, m = META[f];
      const fundiendo = Math.abs(m.color.r - capot.color.r) + Math.abs(m.color.g - capot.color.g) + Math.abs(m.color.b - capot.color.b) + Math.abs(m.roughness - capot.roughness) > .004;
      capot.color.lerp(m.color, k); capot.emissive.lerp(m.emissive, k);
      for (const p of ['metalness', 'roughness', 'clearcoat'] as const) capot[p] += (m[p] - capot[p]) * k;
      // Solo se dibuja si algo cambió: auto quieto y color estable = GPU en reposo.
      if (sucio || movido || fundiendo) { renderer.render(scene, cam); sucio = false; }
      if (primera) { primera = false; cb.current.onListo(); }
      if (!visible) return;
      // Un solo cuadro agendado: controles.update() ya pudo pedir uno vía «change» (si no, se duplicaban hasta congelar la página).
      if (raf) return;
      if (controles.autoRotate || movido || fundiendo) raf = requestAnimationFrame(cuadro);
      // En reposo solo falta el próximo cambio de fase: se despierta justo en ese momento.
      else espera = window.setTimeout(pedir, Math.max(50, proximoCambio(s) * 1000));
    }
    function pedir() { clearTimeout(espera); if (!raf && visible && grupo.children.length) raf = requestAnimationFrame(cuadro); }
    controles.addEventListener('change', () => { sucio = true; pedir(); });

    const ro = new ResizeObserver(() => { ajustar(); sucio = true; if (grupo.children.length) pedir(); });
    ro.observe(el);
    // Fuera de pantalla no se dibuja: ahorra batería en el celular.
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) pedir(); });
    io.observe(el);

    return () => {
      vivo = false;
      cancelAnimationFrame(raf); clearTimeout(espera); controles.dispose(); ro.disconnect(); io.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', perdido);
      geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); env.dispose();
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    };
  }, [acento, quieto, angulo]);

  return <div ref={host} className="hero-auto-lienzo" />;
}

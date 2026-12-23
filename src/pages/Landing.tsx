import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ArrowRight, ArrowsHorizontal } from '../components/iconos';
import { Perfiles } from '../components/Perfiles';
import { Barra, InterruptorTema, ir, Marca } from '../components/ui';
import { useEmpresa } from '../lib/store';
import { portadaLista } from '../lib/prioridad';
import type { Fase } from '../three/HeroAuto';

const HeroAuto = lazy(() => import('../three/HeroAuto'));
const TEXTO_FASE: Record<Fase, string> = { reparado: 'Reparado y barnizado', pendiente: 'Capot: por reparar', proceso: 'Capot: en trabajo' };

/** La orden de ese auto en la demo, al compás del capot. Solo en pantallas anchas. */
const ORDEN: Record<Fase, { pct: number; etapa: string }> = {
  pendiente: { pct: 15, etapa: 'Esperando aprobación' },
  proceso: { pct: 60, etapa: 'En pintura' },
  reparado: { pct: 100, etapa: 'Listo para entregar' },
};

function OrdenEnVivo({ fase }: { fase: Fase }) {
  const { pct, etapa } = ORDEN[fase];
  return (
    <div className="vivo" aria-hidden="true">
      <p className="vivo-tit"><b>Orden 1045</b><span>SUV blanco 2020</span></p>
      <Barra valor={pct} />
      <p className="vivo-pie"><b>{pct} %</b> · {etapa}</p>
    </div>
  );
}

/** Avisa una vez que el auto principal está a la vista (o que se queda la foto): ahí se adelanta lo demás. */
function AvisarLista({ cuando }: { cuando: boolean }) {
  useEffect(() => { if (cuando) portadaLista(); }, [cuando]);
  return null;
}

/** Conexión lenta o ahorro de datos: se queda con la foto, sin bajar el 3D. */
function conexionLenta() {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  // Solo 2G o ahorro de datos: en 3G la foto cubre la espera y el 3D aparece al terminar de bajar.
  return !!c && (!!c.saveData || /(^|-)2g$/.test(c.effectiveType ?? ''));
}

/**
 * Auto de la portada. La foto aparece al instante; el 3D se arma después y la reemplaza
 * con un fundido. Con conexión lenta o sin WebGL queda la foto; con «reducir movimiento», el 3D quieto.
 */
function HeroPortada() {
  const empresa = useEmpresa();
  const [listo, setListo] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [fase, setFase] = useState<Fase>('reparado');
  const [girado, setGirado] = useState(false);
  const lento = useMemo(conexionLenta, []);
  const quieto = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  // El motor 3D pesa: se empieza a bajar cuando la página ya cargó y el navegador está libre,
  // para no competir con el texto, la foto y los botones del primer vistazo.
  const [arrancar, setArrancar] = useState(false);
  useEffect(() => {
    let id = 0, t = 0;
    const ya = () => setArrancar(true);
    const libre = () => { id = typeof requestIdleCallback === 'function' ? requestIdleCallback(ya, { timeout: 1500 }) : setTimeout(ya, 300) as unknown as number; };
    if (document.readyState === 'complete') libre(); else addEventListener('load', libre, { once: true });
    t = window.setTimeout(ya, 4000);
    return () => { removeEventListener('load', libre); clearTimeout(t); if (typeof cancelIdleCallback === 'function') cancelIdleCallback(id); clearTimeout(id); };
  }, []);
  return (
    <div className="hero-3d hero-auto">
      <img className={`hero-poster ${listo ? 'oculto' : ''}`} src={`${import.meta.env.BASE_URL}portada/auto-portada.webp`}
        alt="SUV blanco visto desde el frente" width={960} height={848} fetchPriority="high" decoding="async" />
      {arrancar && !lento && !fallo && (
        <Suspense fallback={null}>
          <HeroAuto acento={empresa.acento} quieto={quieto} onListo={() => setListo(true)} onFase={setFase} onError={() => setFallo(true)} onGirar={() => setGirado(true)} />
        </Suspense>
      )}
      {listo && !girado && <p className="hero-girar" aria-hidden="true"><ArrowsHorizontal size={18} weight="bold" /> Arrastra para girar</p>}
      {listo && <p className={`hero-fase ${fase}`} aria-live="polite"><i aria-hidden="true" />{TEXTO_FASE[fase]}</p>}
      {listo && <OrdenEnVivo fase={fase} />}
      <AvisarLista cuando={listo || fallo || lento} />
    </div>
  );
}

const PRESENTACION = 'https://solucionesconia.cl/desabolladura/';

/**
 * Portada de la demo: una sola pantalla para elegir perfil y entrar. La venta (qué hace, costos,
 * preguntas) vive en PRESENTACION; aquí no se repite.
 */
export default function Landing() {
  return (
    <div className="landing">
      <header className="nav">
        <Marca />
        <nav aria-label="Accesos">
          <button className="nav-link" onClick={() => ir('/cliente')}>Seguimiento</button>
          <InterruptorTema />
        </nav>
      </header>
      <main className="hero">
        <div className="hero-texto">
          <h1>Recorre el taller por dentro</h1>
          <p>Elige cómo entrar. Sin usuario ni clave.</p>
          <Perfiles />
          <a className="hero-mas" href={PRESENTACION}>¿Aún no conoces la app? Mira qué hace <ArrowRight size={18} weight="bold" aria-hidden="true" /></a>
        </div>
        <HeroPortada />
      </main>
    </div>
  );
}

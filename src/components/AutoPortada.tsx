import { useEffect, useRef, useState } from 'react';
import { useEmpresa } from '../lib/store';
import { portadaLista } from '../lib/prioridad';
import { Barra } from './ui';

type Fase = 'reparado' | 'pendiente' | 'proceso';

/** Historia del capot: cuánto dura cada fase (ms) y qué dice la orden mientras tanto. */
const GUION: { fase: Fase; ms: number; texto: string; pct: number; etapa: string }[] = [
  { fase: 'reparado', ms: 4500, texto: 'Reparado y barnizado', pct: 100, etapa: 'Listo para entregar' },
  { fase: 'pendiente', ms: 3400, texto: 'Capot: por reparar', pct: 15, etapa: 'Esperando aprobación' },
  { fase: 'proceso', ms: 3400, texto: 'Capot: en trabajo', pct: 60, etapa: 'En pintura' },
];

const BASE = `${import.meta.env.BASE_URL}portada/`;
const MASCARA = `url("${BASE}suv-capot.webp")`;

/**
 * SUV de la portada: foto de estudio creada con IA, sin marca. El capot se pinta encima con la máscara
 * suv-capot.webp, que calza píxel a píxel con la foto: si se cambia una, hay que rehacer la otra.
 * El marcado de la foto es el mismo de la portada estática (index.html).
 */
export function AutoPortada() {
  const { acento } = useEmpresa();
  const [i, setI] = useState(0);
  const img = useRef<HTMLImageElement>(null);
  const { fase, ms, texto, pct, etapa } = GUION[i];
  useEffect(() => { if (img.current?.complete) portadaLista(); }, []);
  useEffect(() => {
    const t = setTimeout(() => setI(n => (n + 1) % GUION.length), ms);
    return () => clearTimeout(t);
  }, [i, ms]);
  return (
    <div className="hero-3d hero-auto">
      <div className="auto-foto">
        <img ref={img} src={`${BASE}suv-1600.webp`} srcSet={`${BASE}suv-900.webp 900w, ${BASE}suv-1600.webp 1600w`} sizes="(max-width: 960px) 100vw, 60vw"
          alt="SUV blanco de estudio. Su capot se marca por reparar, pasa a trabajo y queda reparado" width={1600} height={747} fetchPriority="high"
          onLoad={portadaLista} onError={portadaLista} />
        {(['pendiente', 'proceso'] as const).map(f => (
          <span key={f} className={`auto-capot ${f} ${fase === f ? 'on' : ''}`} aria-hidden="true"
            style={{ maskImage: MASCARA, WebkitMaskImage: MASCARA, ...(f === 'pendiente' && { backgroundColor: acento }) }} />
        ))}
      </div>
      <p className={`hero-fase ${fase}`} aria-hidden="true"><i />{texto}<span>Orden 1045 · {pct} %</span></p>
      <small className="hero-ia">Imagen referencial creada con IA</small>
      <div className="vivo" aria-hidden="true">
        <p className="vivo-tit"><b>Orden 1045</b><span>SUV blanco 2020</span></p>
        <Barra valor={pct} />
        <p className="vivo-pie"><b>{pct} %</b> · {etapa}</p>
      </div>
    </div>
  );
}

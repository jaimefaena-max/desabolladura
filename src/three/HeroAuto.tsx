import { useEffect, useRef } from 'react';
import type { EstadoPieza, PiezaId } from '../lib/types';
import { montarAuto } from './portada';
import type { Fase } from './portadaMotor';

/**
 * Autos de la portada: el mismo auto por piezas de la app (carModel.ts), dibujado en un hilo aparte
 * (ver portadaMotor.ts). Se giran con el dedo o el mouse.
 */
export type { Fase };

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
}

/**
 * Auto principal: el SUV blanco de la orden 1045 de la demo, que muestra la tarjeta «en vivo». Gira
 * despacio y su capot pasa por «por reparar», «en trabajo» y «reparado».
 * La foto fija es public/portada/auto-portada.webp; si cambian color, ángulo o encuadre, hay que rehacerla.
 */
export default function HeroAuto({ acento, onListo, onFase, onError, onGirar, quieto = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const cb = useRef({ onListo, onFase, onError, onGirar });
  cb.current = { onListo, onFase, onError, onGirar };
  useEffect(() => {
    const auto = montarAuto(host.current!, { carroceria: 'suv', color: '#e9eaec', acento, angulo: 38, principal: true, quieto }, a => {
      if (a.t === 'fase') cb.current.onFase(a.fase); else if (a.t === 'listo') cb.current.onListo(); else cb.current.onError();
    }, () => cb.current.onGirar?.());
    return () => auto.fin();
  }, [acento, quieto]);
  return <div ref={host} className="hero-auto-lienzo" role="img" aria-label="SUV blanco; se puede girar. El capot se marca por reparar, pasa a trabajo y queda reparado" />;
}

/** Sedán de «El cliente ve su auto»: sus piezas siguen el avance de la barra. */
export function AutoAvance({ acento, estados, etiqueta, onError }: { acento: string; estados: Partial<Record<PiezaId, EstadoPieza>>; etiqueta: string; onError: () => void }) {
  const host = useRef<HTMLDivElement>(null), auto = useRef<ReturnType<typeof montarAuto>>(null);
  const actual = useRef(estados), error = useRef(onError);
  actual.current = estados; error.current = onError;
  useEffect(() => {
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const a = montarAuto(host.current!, { carroceria: 'sedan', color: '#a9aeb4', acento, angulo: 232, principal: false, quieto }, x => { if (x.t === 'fallo') error.current(); });
    a.estados(actual.current);
    auto.current = a;
    return () => { a.fin(); auto.current = null; };
  }, [acento]);
  useEffect(() => { auto.current?.estados(estados); }, [estados]);
  return <div ref={host} className="viewer" role="img" aria-label={etiqueta} />;
}

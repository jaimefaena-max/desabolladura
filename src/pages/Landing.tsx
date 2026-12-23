import { AutoPortada } from '../components/AutoPortada';
import { ArrowRight } from '../components/iconos';
import { Perfiles } from '../components/Perfiles';
import { InterruptorTema, ir, Marca } from '../components/ui';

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
        <AutoPortada />
      </main>
    </div>
  );
}

import { ArrowRight, Briefcase, Car, Wrench } from './iconos';

/**
 * Entradas de la demo, en la portada y en #/entrar. Son enlaces: #/entrar/<rol> abre la sesión de
 * ejemplo (EntradaDirecta, en main.tsx). El cliente no tiene sesión: va al seguimiento de un auto de prueba.
 * La portada estática de index.html repite estos textos.
 */
const PERFILES = [
  { titulo: 'Administrador', detalle: 'Tablero, órdenes, precios y cobros', href: '#/entrar/admin', Icono: Briefcase },
  { titulo: 'Trabajador', detalle: 'Ingresa autos y marca el avance', href: '#/entrar/maestro', Icono: Wrench },
  { titulo: 'Cliente', detalle: 'Sigue su auto en 3D y aprueba', href: '#/cliente/demo', Icono: Car },
];

export function Perfiles() {
  return (
    <nav className="perfiles" aria-label="Perfiles de la demo">
      {PERFILES.map(({ titulo, detalle, href, Icono }) => (
        <a key={titulo} className="perfil" href={href}>
          <span className="avatar claro" aria-hidden="true"><Icono size={32} weight="duotone" /></span>
          <span><b>{titulo}</b><small>{detalle}</small></span>
          <ArrowRight size={24} className="perfil-flecha" aria-hidden="true" />
        </a>
      ))}
    </nav>
  );
}

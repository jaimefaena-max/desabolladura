import { Perfiles } from '../components/Perfiles';
import { InterruptorTema, ir, Marca } from '../components/ui';

export default function Login() {
  return (
    <div className="login">
      <header className="login-top"><Marca onClick={() => ir('/')} /><InterruptorTema /></header>
      <main className="login-caja">
        <h1>Entrar a la demo</h1>
        <p className="sub">Elige un perfil. No necesitas usuario ni clave.</p>
        <Perfiles />
      </main>
    </div>
  );
}

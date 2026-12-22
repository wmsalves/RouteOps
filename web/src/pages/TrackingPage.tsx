import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/resources';
import { useAuth } from '../auth/AuthContext';
import { ErrorMessage } from '../components/common';
import { Icon, Logo } from '../components/Icon';
import { VehicleImage } from '../components/VehicleImage';
import { isFinished } from '../rules';
import { trackingMessage, trackingStep, trackingSteps } from '../tracking';
import { useAsync } from '../useAsync';

const REFRESH_INTERVAL_MS = 60_000;

/** Página de quem espera a encomenda: abre sem login e fora do menu da operação. */
export function TrackingPage() {
  const { code = '' } = useParams();
  const { demo } = useAuth();
  const { data, error, reload } = useAsync(() => api.track(code), [code]);
  const waiting = data !== null && !isFinished(data.status);

  useEffect(() => {
    document.title = 'Acompanhe sua entrega';
    return () => { document.title = 'RouteOps'; };
  }, []);

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void reload(), REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [waiting, reload]);

  const message = data && trackingMessage(data);
  const step = data ? trackingStep(data) : -1;
  return (
    <main className="login">
      <section className="card tracking" aria-labelledby="tracking-title">
        <div className="block login-intro">
          <VehicleImage model="" />
          <Logo />
          {message ? (
            <>
              <p className="muted">{data.description}{data.newAttempt && ', nova tentativa'}</p>
              <h1 id="tracking-title">{message.title}</h1>
              <p>{message.detail}</p>
            </>
          ) : <h1 id="tracking-title">{error ? 'Entrega não encontrada' : 'Buscando a sua entrega'}</h1>}
        </div>
        <ErrorMessage message={error} />
        {step >= 0 && (
          <ol className="block tracking-steps">
            {trackingSteps.map((label, index) => (
              <li key={label} className={index <= step ? 'reached' : ''} aria-current={index === step ? 'step' : undefined}>
                <span className="tracking-mark">{index <= step && <Icon name="done" size={16} />}</span>{label}
              </li>
            ))}
          </ol>
        )}
        {waiting && <p className="muted small">A página se atualiza sozinha. O horário é uma estimativa e pode mudar com o trânsito.</p>}
        {demo && <Link className="button" to="/">Voltar à demonstração</Link>}
      </section>
    </main>
  );
}

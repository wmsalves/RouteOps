import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/resources';
import { useAuth } from '../auth/AuthContext';
import { ErrorMessage, LoadError } from '../components/common';
import { Icon, Logo } from '../components/Icon';
import { VehicleImage } from '../components/VehicleImage';
import { isFinished } from '../rules';
import { trackingFailure, trackingMessage, trackingStep, trackingSteps } from '../tracking';
import { useAsync } from '../useAsync';

const REFRESH_INTERVAL_MS = 60_000;

/** Página de quem espera a encomenda: abre sem login e fora do menu da operação. */
export function TrackingPage() {
  const { code = '' } = useParams();
  const { demo } = useAuth();
  const { data, failure, reload } = useAsync(() => api.track(code), [code]);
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
  const problem = failure && trackingFailure(failure);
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
          ) : <h1 id="tracking-title">{problem?.title ?? 'Buscando a sua entrega'}</h1>}
        </div>
        {problem && !problem.retry && <ErrorMessage message={problem.detail} />}
        {problem?.retry && (
          // Com a entrega na tela, o título não muda, e o aviso precisa dizer sozinho o que houve.
          <LoadError loads={[{ error: message ? `Não deu para atualizar. ${problem.detail}` : problem.detail, reload }]} />
        )}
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

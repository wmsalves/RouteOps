import type { RoutePath } from '../api/types';

/** Explica de onde vem o traçado e dá o crédito que o serviço de rotas pede. */
export function RouteSource({ path }: { path: RoutePath | null }) {
  if (!path) return null;
  if (path.approximate) return <>Linhas retas entre as paradas: o trajeto pelas ruas não está disponível agora.</>;
  return (
    <>
      Trajeto pelas ruas calculado com OSRM e dados do OpenStreetMap.{' '}
      <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Corrigir o mapa</a>
    </>
  );
}

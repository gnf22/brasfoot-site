import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '../../firebase';
import { escolhaCaches } from '../../services/cacheService';
import { CONTEXTOS_ATIVOS, ContextoId, Disputa, ouvirDisputa } from '../../services/escolhaService';
import PenaltyShootout from './PenaltyShootout';

// Abre a disputa para todos os técnicos logados assim que o admin dá o apito.
const MARGEM_MS = 20000;

const PenaltyLive: React.FC = () => {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [vivas, setVivas] = useState<Partial<Record<ContextoId, string | null>>>({});
  const [disputa, setDisputa] = useState<Disputa | null>(null);
  const [fechadas, setFechadas] = useState<string[]>([]);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (!user) return;
    // clubes e seleções têm cada um o seu processo; qualquer um pode ter uma disputa no ar
    const subs = CONTEXTOS_ATIVOS.map(ctx => escolhaCaches[ctx].subscribe(e =>
      setVivas(v => ({ ...v, [ctx]: e?.ativa ? e.disputaAoVivo ?? null : null }))));
    return () => subs.forEach(u => u());
  }, [user]);

  const aoVivo = CONTEXTOS_ATIVOS.map(c => vivas[c]).find(Boolean) ?? null;

  useEffect(() => {
    // a disputa continua na tela depois que o admin entrega o clube (até o técnico fechar)
    if (!aoVivo) return;
    return ouvirDisputa(aoVivo, setDisputa);
  }, [aoVivo]);

  if (!user || !disputa || fechadas.includes(disputa.id)) return null;
  if (Date.now() > disputa.inicio + disputa.duracao + MARGEM_MS) return null;

  return (
    <PenaltyShootout
      disputa={disputa}
      inicio={disputa.inicio}
      aoVivo
      onClose={() => setFechadas(f => [...f, disputa.id])}
    />
  );
};

export default PenaltyLive;

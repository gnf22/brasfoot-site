import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '../../firebase';
import { escolhaCache } from '../../services/cacheService';
import { Disputa, ouvirDisputa } from '../../services/escolhaService';
import PenaltyShootout from './PenaltyShootout';

// Abre a disputa para todos os técnicos logados assim que o admin dá o apito.
const MARGEM_MS = 20000;

const PenaltyLive: React.FC = () => {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [aoVivo, setAoVivo] = useState<string | null>(null);
  const [disputa, setDisputa] = useState<Disputa | null>(null);
  const [fechadas, setFechadas] = useState<string[]>([]);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (!user) return;
    return escolhaCache.subscribe(e => setAoVivo(e?.ativa ? e.disputaAoVivo ?? null : null));
  }, [user]);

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

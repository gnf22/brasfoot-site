import { db } from '../firebase';
import { doc, getDoc, setDoc, onSnapshot, collection, serverTimestamp } from 'firebase/firestore';

export interface SeasonData {
  currentYear: number;
  status?: 'ongoing' | 'end_of_season';
}

export interface CoachSeasonReport {
  teamId: string;
  teamName: string;
  teamLogoUrl: string;
  ownerName: string;
  ownerPhoto?: string | null;
  previousPrestige: number;
  newPrestige: number;
  delta: number;
  status: 'permance' | 'demitido' | 'confianca' | 'renovacao';
  statusText: string;
  details?: string;
  riskPercent?: number;
}

export interface NewsItem {
  id?: string;
  title: string;
  content: string;
  type: 'transfer' | 'season_end' | 'resignation' | 'renewal';
  date: string;
  imageUrl?: string;
  timestamp?: any;
  seasonReportList?: CoachSeasonReport[];
  coachName?: string;
  coachPhotoUrl?: string;
  teamName?: string;
  teamLogoUrl?: string;
  prestige?: number;
  years?: number;
}

/** Balanço de uma temporada encerrada (fica guardado em temporadas/{ano} para consulta). */
export interface BalancoTemporada extends NewsItem {
  ano: number;
}

export const salvarBalanco = async (ano: number, report: NewsItem): Promise<void> => {
  await setDoc(doc(db, 'temporadas', String(ano)), { ...report, ano, salvoEm: serverTimestamp() });
};

/** Balanços já guardados, do mais recente para o mais antigo. */
export const subscribeBalancos = (callback: (lista: BalancoTemporada[]) => void) =>
  onSnapshot(collection(db, 'temporadas'), (snap) => {
    const lista = snap.docs.map((d) => ({ ...(d.data() as BalancoTemporada), id: d.id }));
    lista.sort((a, b) => (b.ano || 0) - (a.ano || 0));
    callback(lista);
  }, () => callback([])); // sem login as regras não deixam ler: só não mostra

export const getSeasonData = async (): Promise<SeasonData> => {
  const docRef = doc(db, 'settings', 'season');
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists()) {
    const initialSeason: SeasonData = { currentYear: 2026, status: 'ongoing' };
    await setDoc(docRef, initialSeason);
    return initialSeason;
  }
  return docSnap.data() as SeasonData;
};

export const updateSeasonYear = async (newYear: number): Promise<void> => {
  const docRef = doc(db, 'settings', 'season');
  await setDoc(docRef, { currentYear: newYear, status: 'ongoing' }, { merge: true });
};

export const subscribeToSeason = (callback: (season: SeasonData) => void) => {
  const docRef = doc(db, 'settings', 'season');
  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists()) {
      callback(docSnap.data() as SeasonData);
    } else {
      callback({ currentYear: 2026, status: 'ongoing' });
    }
  });
};

// --- Prestige Calculation ---
const getCompetitionRank = (comp: string, val: string): number => {
  if (!val || val === 'Nenhuma' || val === '-') return -1;
  if (comp === 'serieA') {
    const map: Record<string, number> = {
      'Rebaixado': 0,
      'Permanecer': 1,
      'Top 6': 2,
      'Top 4': 3,
      'Top 2': 4,
      'Campeão': 5,
      // metas antigas (por fase do mata-mata) valem o degrau equivalente
      'Quartas de Final': 2,
      'Semi Final': 3,
      'Final': 4
    };
    return map[val] ?? -1;
  }
  if (comp === 'serieB') {
    const map: Record<string, number> = {
      'Não Subir': 0,
      'Subir': 1,
      'Campeão': 2
    };
    return map[val] ?? -1;
  }
  if (comp === 'copaBrasil') {
    const map: Record<string, number> = {
      'Primeira Fase': 1,
      'Segunda Fase': 2,
      'Terceira Fase': 3,
      'Oitavas': 4,
      'Oitavas de Final': 4,
      'Quartas': 5,
      'Quartas de Final': 5,
      'Semi': 6,
      'Semi Final': 6,
      'Semifinal': 6,
      'Final': 7,
      'Campeão': 8
    };
    return map[val] ?? -1;
  }
  const map: Record<string, number> = {
    'Pré Libertadores': 1,
    'Pré-Libertadores': 1,
    'Fase de Grupos': 2,
    'Oitavas': 3,
    'Oitavas de Final': 3,
    'Quartas': 4,
    'Quartas de Final': 4,
    'Semi': 5,
    'Semi Final': 5,
    'Semifinal': 5,
    'Final': 6,
    'Campeão': 7
  };
  return map[val] ?? -1;
};

/** Degraus da meta da Série A por posição (vale para qualquer formato do campeonato). */
export const SERIE_A_METAS = ['Permanecer', 'Top 6', 'Top 4', 'Top 2', 'Campeão'];

/** Meta da Série A no formato de posição (metas antigas por fase viram o degrau equivalente). */
export const formatGoalSerieA = (goal?: string): string => {
  const g = formatGoalName(goal);
  if (g === 'Quartas de Final') return 'Top 6';
  if (g === 'Semi Final') return 'Top 4';
  if (g === 'Final') return 'Top 2';
  return g;
};

export const formatGoalName = (goal?: string): string => {
  if (!goal) return 'Nenhuma';
  const g = goal.trim();
  if (g === 'Oitavas') return 'Oitavas de Final';
  if (g === 'Quartas') return 'Quartas de Final';
  if (g === 'Semi' || g === 'Semifinal') return 'Semi Final';
  return g;
};

// --- Prestige Calculation ---
// Valores RPG de prestígio comparando resultado vs meta estipulada
export const calculateGoalXP = (
  competition: 'serieA' | 'serieB' | 'copaBrasil' | 'internacional',
  result: string,
  clubStatus: string = 'Grande',
  goal?: string
): { xp: number; desc: string } => {
  if (!result || result === 'Nenhuma' || result === '-') return { xp: 0, desc: '' };

  const resRank = getCompetitionRank(competition, result);
  const goalRank = goal && goal !== 'Nenhuma' && goal !== '-' ? getCompetitionRank(competition, goal) : -1;

  let xp = 0;
  let desc = '';

  const getRankBaseXP = (rank: number): number => {
    const map: Record<number, number> = {
      1: 1,
      2: 1,
      3: 1,
      4: 2,
      5: 2,
      6: 3,
      7: 3,
      8: 5
    };
    return map[rank] ?? 2;
  };

  if (resRank === 0) {
    // Rebaixado / Não Subir (Catástrofe no futebol brasileiro!)
    xp = competition === 'serieA' ? -35 : -15;
    desc = `${result} (${xp} pts)`;
  } else if (goalRank > 0) {
    // Temos meta definida: comparar Result com Meta!
    if (resRank < goalRank) {
      // Ficou ABAIXO DA META: no Brasil a cobrança é implacável!
      const diff = goalRank - resRank;
      xp = diff === 1 ? -10 : diff === 2 ? -20 : diff === 3 ? -30 : diff === 4 ? -40 : -50;
      desc = `${result} • Abaixo da meta (${xp} pts)`;
    } else if (resRank === goalRank) {
      // META ATINGIDA (obrigação do cargo, ganho modesto para não inflacionar)
      xp = getRankBaseXP(resRank);
      desc = `${result} • Meta atingida (+${xp} pts)`;
    } else {
      // SUPEROU A META!
      const base = getRankBaseXP(goalRank);
      const diff = resRank - goalRank;
      xp = Math.min(15, base + diff * 3);
      desc = `${result} • Superou meta (+${xp} pts)`;
    }
  } else {
    // Sem meta explícita (ganho modesto)
    xp = getRankBaseXP(resRank);
    desc = `${result} (+${xp} pts)`;
  }

  // Multiplicador de Porte do Clube (clube Grande pune muito mais em fracassos)
  if (clubStatus === 'Grande' && xp < 0) {
    xp = Math.round(xp * 1.3);
    desc = desc.replace(/\(-\d+ pts\)/, `(${xp} pts • Pressão Clube Grande)`);
  }

  // Multiplicador de Porte do Clube
  if (clubStatus === 'Pequeno') {
    if (xp > 0) {
      xp = Math.round(xp * 1.5);
      desc = desc.replace(/\(\+\d+ pts\)/, `(+${xp} pts • Pequeno)`);
    } else if (xp < 0) {
      xp = Math.round(xp * 0.5);
      desc = desc.replace(/\(-\d+ pts\)/, `(${xp} pts • Pequeno)`);
    }
  } else if (clubStatus === 'Médio') {
    if (xp > 0) {
      xp = Math.round(xp * 1.25);
      desc = desc.replace(/\(\+\d+ pts\)/, `(+${xp} pts • Médio)`);
    } else if (xp < 0) {
      xp = Math.round(xp * 0.75);
      desc = desc.replace(/\(-\d+ pts\)/, `(${xp} pts • Médio)`);
    }
  }

  return { xp, desc };
};

/** Risco de demissão (%) no fim da temporada; 0 = fora de risco. Mesma conta usada no sorteio. */
export const calcularRiscoDemissao = (newPrestige: number, totalDelta: number, clubStatus?: string): number => {
  const isAtRisk = newPrestige <= 65 || totalDelta <= -15 || (clubStatus === 'Grande' && newPrestige <= 70);
  if (!isAtRisk) return 0;
  // Futebol Brasileiro: Cobrança altíssima! Quanto menor o prestígio ou pior a temporada, maior o risco de demissão.
  let riskPercent = Math.min(95, Math.max(25, (70 - newPrestige) * 2.2 + 25));
  if (clubStatus === 'Grande') riskPercent += 30;
  else if (clubStatus === 'Médio') riskPercent += 15;
  else if (clubStatus === 'Pequeno') riskPercent -= 5;
  if (totalDelta <= -10) riskPercent += 20;
  if (totalDelta <= -25) riskPercent += 20;
  return Math.min(95, Math.max(25, riskPercent));
};

/** Técnico demitido do clube não pode voltar a ele na temporada indicada. */
export const demitidoDoClube = (team: { demitidos?: Record<string, number> }, uid: string | null | undefined, temporada: number): boolean =>
  !!uid && team.demitidos?.[uid] === temporada;

export const calculateNextSeasonGoals = (
  team: { division?: 'A' | 'B' | 'NONE'; clubStatus?: string; goals?: { serieA?: string; serieB?: string; copaBrasil?: string; internacional?: string } },
  results: { serieA?: string; serieB?: string; copaBrasil?: string; internacional?: string }
) => {
  const status = team.clubStatus || 'Grande';
  const currentGoals = team.goals || {};

  const adjustGoal = (
    currentGoal: string | undefined,
    result: string | undefined,
    competition: 'serieA' | 'serieB' | 'copaBrasil' | 'internacional',
    ladder: string[],
    minIdx: number
  ): string => {
    if (!result || result === 'Nenhuma' || result === '-') return currentGoal || ladder[minIdx];
    const currIdx = Math.max(minIdx, ladder.indexOf(currentGoal || ladder[minIdx]));
    const resRank = getCompetitionRank(competition, result);
    const goalRank = currentGoal ? getCompetitionRank(competition, currentGoal) : ladder.indexOf(ladder[minIdx]);

    if (resRank > goalRank) {
      // Superou a meta: aumenta a exigência para a próxima temporada (+1 degrau)
      return ladder[Math.min(ladder.length - 1, currIdx + 1)];
    } else if (resRank < goalRank && resRank > 0) {
      // Ficou abaixo da meta: reduz a exigência para a próxima temporada (-1 degrau, sem descer do mínimo do porte do clube)
      return ladder[Math.max(minIdx, currIdx - 1)];
    }
    return ladder[currIdx];
  };

  const serieALadder = SERIE_A_METAS;
  const minSerieA = status === 'Grande' ? 1 : 0;

  const copaBrasilLadder = [
    'Primeira Fase',
    'Segunda Fase',
    'Terceira Fase',
    'Oitavas de Final',
    'Quartas de Final',
    'Semi Final',
    'Final',
    'Campeão'
  ];
  const minCopa = status === 'Grande' ? 3 : status === 'Médio' ? 1 : 0;

  const interLadder = [
    'Pré Libertadores',
    'Fase de Grupos',
    'Oitavas de Final',
    'Quartas de Final',
    'Semi Final',
    'Final',
    'Campeão'
  ];
  const minInter = status === 'Grande' ? 1 : 0;

  return {
    serieA: team.division === 'B' ? 'Nenhuma' : adjustGoal(currentGoals.serieA ? formatGoalSerieA(currentGoals.serieA) : undefined, results.serieA, 'serieA', serieALadder, minSerieA),
    serieB: team.division === 'B' ? (results.serieB === 'Campeão' ? 'Campeão' : 'Subir') : 'Nenhuma',
    copaBrasil: adjustGoal(currentGoals.copaBrasil, results.copaBrasil, 'copaBrasil', copaBrasilLadder, minCopa),
    internacional: adjustGoal(currentGoals.internacional, results.internacional, 'internacional', interLadder, minInter)
  };
};

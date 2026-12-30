// Metas justas: a meta de cada clube sai do porte do clube misturado com o que ele fez
// nas últimas temporadas (a mais recente pesa mais). Assim todo técnico é cobrado pelo
// mesmo critério, e não por uma meta que só subiu ou desceu um degrau por ano.

export type Comp = 'serieA' | 'serieB' | 'copaBrasil' | 'internacional';
export type ResultadosClube = Partial<Record<Comp, string>>;
export type Metas = { serieA: string; serieB: string; copaBrasil: string; internacional: string };
type Porte = 'Grande' | 'Médio' | 'Pequeno';

export const LADDER_SERIE_A = ['Permanecer', 'Top 6', 'Top 4', 'Top 2', 'Campeão'];
export const LADDER_COPA = ['Primeira Fase', 'Segunda Fase', 'Terceira Fase', 'Oitavas de Final', 'Quartas de Final', 'Semi Final', 'Final', 'Campeão'];
export const LADDER_INTER = ['Pré Libertadores', 'Fase de Grupos', 'Oitavas de Final', 'Quartas de Final', 'Semi Final', 'Final', 'Campeão'];

/** Degrau (índice na escada) do resultado; Rebaixado vale -1. undefined = não disputou. */
const degrau = (comp: Comp, r?: string): number | undefined => {
  if (!r) return undefined;
  const v = r.trim();
  if (!v || v === 'Nenhuma' || v === '-') return undefined;
  if (comp === 'serieA') {
    if (v === 'Rebaixado') return -1;
    const antigas: Record<string, number> = { 'Quartas de Final': 1, 'Semi Final': 2, 'Final': 3 };
    const i = LADDER_SERIE_A.indexOf(v);
    return i >= 0 ? i : antigas[v];
  }
  const norm: Record<string, string> = {
    'Oitavas': 'Oitavas de Final', 'Quartas': 'Quartas de Final', 'Semi': 'Semi Final', 'Semifinal': 'Semi Final', 'Pré-Libertadores': 'Pré Libertadores'
  };
  const n = norm[v] || v;
  const ladder = comp === 'copaBrasil' ? LADDER_COPA : comp === 'internacional' ? LADDER_INTER : [];
  const i = ladder.indexOf(n);
  return i >= 0 ? i : undefined;
};

/** Por porte: meta de partida, piso e teto (índices na escada). */
const REGRAS: Record<'serieA' | 'copaBrasil' | 'internacional', Record<Porte, { base: number; min: number; max: number }>> = {
  serieA: {
    Grande: { base: 1, min: 0, max: 3 },   // parte de Top 6, no máximo Top 2
    'Médio': { base: 0, min: 0, max: 2 },  // parte de Permanecer, no máximo Top 4
    Pequeno: { base: 0, min: 0, max: 1 }   // parte de Permanecer, no máximo Top 6
  },
  copaBrasil: {
    Grande: { base: 3, min: 2, max: 5 },   // Oitavas; entre Terceira Fase e Semi
    'Médio': { base: 2, min: 1, max: 4 },  // Terceira Fase; entre Segunda Fase e Quartas
    Pequeno: { base: 1, min: 0, max: 3 }   // Segunda Fase; entre Primeira Fase e Oitavas
  },
  internacional: {
    Grande: { base: 2, min: 1, max: 4 },   // Oitavas; entre Fase de Grupos e Semi
    'Médio': { base: 1, min: 0, max: 3 },  // Fase de Grupos; até Quartas
    Pequeno: { base: 1, min: 0, max: 2 }   // Fase de Grupos; até Oitavas
  }
};

/** Quanto o histórico pesa contra o porte: no campeonato o desempenho diz mais; nas copas a sorte pesa. */
const PESO_HISTORICO: Record<'serieA' | 'copaBrasil' | 'internacional', number> = { serieA: 2 / 3, copaBrasil: 1 / 2, internacional: 1 / 2 };
/** Pesos das temporadas, da mais recente para a mais antiga. */
const PESOS_TEMPORADA = [3, 2, 1];

const metaDe = (comp: 'serieA' | 'copaBrasil' | 'internacional', porte: Porte, historico: ResultadosClube[]): string => {
  const regra = REGRAS[comp][porte];
  const ladder = comp === 'serieA' ? LADDER_SERIE_A : comp === 'copaBrasil' ? LADDER_COPA : LADDER_INTER;
  let soma = 0, pesos = 0;
  historico.slice(0, PESOS_TEMPORADA.length).forEach((h, i) => {
    const d = degrau(comp, h[comp]);
    if (d === undefined) return;
    soma += d * PESOS_TEMPORADA[i];
    pesos += PESOS_TEMPORADA[i];
  });
  let alvo = regra.base;
  if (pesos > 0) {
    const media = soma / pesos;
    const w = PESO_HISTORICO[comp];
    alvo = Math.round(regra.base * (1 - w) + media * w);
  }
  return ladder[Math.min(regra.max, Math.max(regra.min, alvo))];
};

/**
 * Metas da temporada para um clube.
 * historico: resultados do clube, da temporada mais recente para a mais antiga (até 3 contam).
 */
export const calcularMetasJustas = (
  team: { division?: 'A' | 'B' | 'NONE'; clubStatus?: string },
  historico: ResultadosClube[]
): Metas => {
  const porte: Porte = team.clubStatus === 'Médio' || team.clubStatus === 'Pequeno' ? team.clubStatus : 'Grande';
  return {
    serieA: team.division === 'B' ? 'Nenhuma' : metaDe('serieA', porte, historico),
    serieB: team.division === 'B' ? 'Subir' : 'Nenhuma',
    copaBrasil: metaDe('copaBrasil', porte, historico),
    internacional: metaDe('internacional', porte, historico)
  };
};

/** Resultados de um clube lidos do texto do balanço ("Série A: Top 6 • Superou meta (...) • Copa do Brasil: ..."). */
export const resultadosDoBalanco = (details?: string): ResultadosClube => {
  const out: ResultadosClube = {};
  if (!details) return out;
  const rotulos: [string, Comp][] = [['Série A', 'serieA'], ['Série B', 'serieB'], ['Copa do Brasil', 'copaBrasil'], ['Internacional', 'internacional']];
  for (const parte of details.split('•')) {
    const p = parte.trim();
    for (const [rot, comp] of rotulos) {
      if (p.startsWith(rot + ':')) {
        // "Série A: Rebaixado (-45 pts ...)" -> "Rebaixado"
        out[comp] = p.slice(rot.length + 1).replace(/\(.*$/, '').trim();
      }
    }
  }
  return out;
};

/** Histórico de um clube nos balanços guardados, do mais recente para o mais antigo. */
export const historicoDoClube = (
  teamId: string,
  balancos: { ano: number | string; seasonReportList?: { teamId: string; details?: string }[] }[],
  anteriorA?: number
): ResultadosClube[] =>
  [...balancos]
    .filter((b) => anteriorA === undefined || Number(b.ano) < anteriorA)
    .sort((a, b) => Number(b.ano) - Number(a.ano))
    .map((b) => b.seasonReportList?.find((r) => r.teamId === teamId))
    .filter((r): r is { teamId: string; details?: string } => !!r)
    .map((r) => resultadosDoBalanco(r.details));

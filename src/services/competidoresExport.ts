// "Exportar competidores": quem disputa cada competição e quem é o técnico de cada um,
// num .json para o site do ranking importar (em vez de ler o banco do FutNews).

export type CompeticaoExport = 'clubes' | 'copa_do_mundo' | 'euro' | 'copa_america';

export const NOME_COMPETICAO: Record<CompeticaoExport, string> = {
  clubes: 'Clubes',
  copa_do_mundo: 'Copa do Mundo',
  euro: 'Euro',
  copa_america: 'Copa América',
};

export interface Competidor {
  id: string;
  clube: string;
  selecao: boolean;
  /** nome do técnico (null = sem técnico) */
  dono: string | null;
  ownerId: string | null;
  logo: string | null;
  cor: string | null;
  cor2: string | null;
  /** grupo no torneio (ex.: "A"), só nas seleções */
  grupo?: string;
  /** divisão no FutNews (A, B), só nos clubes */
  divisao?: string;
}

export interface ArquivoCompetidores {
  tipo: 'brasfoot-futnews-competidores';
  versao: 1;
  competicao: CompeticaoExport;
  nome: string;
  temporada: number;
  exportadoEm: string;
  competidores: Competidor[];
}

interface TimeFutnews {
  id: string;
  name: string;
  logoUrl?: string;
  color?: string;
  secondaryColor?: string;
  ownerId?: string | null;
  ownerName?: string | null;
  isActive?: boolean;
  division?: string;
}
interface UsuarioFutnews { id: string; name?: string; displayName?: string }

function competidor(t: TimeFutnews, selecao: boolean, users: UsuarioFutnews[]): Competidor {
  const u = t.ownerId ? users.find(x => x.id === t.ownerId) : undefined;
  return {
    id: t.id,
    clube: t.name,
    selecao,
    dono: t.ownerId ? (u?.name || u?.displayName || t.ownerName || null) : null,
    ownerId: t.ownerId || null,
    logo: t.logoUrl || null,
    cor: t.color || null,
    cor2: t.secondaryColor || null,
  };
}

/** clubes que disputam a temporada: ativos e numa divisão */
export function competidoresClubes(teams: TimeFutnews[], users: UsuarioFutnews[]): Competidor[] {
  return teams
    .filter(t => t.isActive !== false && (t.division ?? 'A') !== 'NONE')
    .map(t => ({ ...competidor(t, false, users), divisao: t.division ?? 'A' }))
    .sort((a, b) => (a.divisao || '').localeCompare(b.divisao || '') || a.clube.localeCompare(b.clube, 'pt-BR'));
}

/** seleções nos grupos do torneio com o prefixo dado (WC, EURO, CA), na ordem dos grupos */
export function competidoresTorneio(grupos: Record<string, string[]>, prefixo: string, selecoes: TimeFutnews[], users: UsuarioFutnews[]): Competidor[] {
  const out: Competidor[] = [];
  Object.keys(grupos).filter(g => g.startsWith(prefixo + '_')).sort().forEach(g => {
    (grupos[g] || []).forEach(id => {
      const t = selecoes.find(s => s.id === id);
      if (t) out.push({ ...competidor(t, true, users), grupo: g.slice(prefixo.length + 1) });
    });
  });
  return out;
}

export function baixarCompetidores(competicao: CompeticaoExport, temporada: number, competidores: Competidor[]) {
  const arq: ArquivoCompetidores = {
    tipo: 'brasfoot-futnews-competidores',
    versao: 1,
    competicao,
    nome: NOME_COMPETICAO[competicao],
    temporada,
    exportadoEm: new Date().toISOString(),
    competidores,
  };
  const blob = new Blob([JSON.stringify(arq, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `competidores_${competicao}_${temporada}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

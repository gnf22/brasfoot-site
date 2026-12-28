/* Lê a temporada exportada pela versão ADM do Brasfoot (.json, versão 3 ou mais) e diz,
 * para cada clube do FutNews, até onde ele chegou em cada competição. */

export type CompSite = 'serieA' | 'serieB' | 'copaBrasil' | 'internacional';

export interface ResultadoDoJogo {
  valor: string;          // degrau do site ("Quartas de Final", "Campeão"...)
  origem: string;         // nome da competição no jogo
  detalhe: string;        // "último jogo: 1–2 para o São Paulo · 06/07"
  emAndamento: boolean;   // a competição ainda não acabou no jogo
}

export interface LeituraClube {
  encontrado: boolean;
  resultados: Partial<Record<CompSite, ResultadoDoJogo>>;
}

export interface TemporadaBrasfoot {
  ano: number;
  dataNoJogo: string;
  completa: boolean;
  ler: (nomeClube: string) => LeituraClube;
}

interface TJ {
  formato: string; versao: number; ano: number; dataNoJogo: string; temporadaCompleta: boolean;
  competicoes: { i: number; nome: string; tipo: string; pais: string | null }[];
  clubes: { i: number; nome: string; pais: string | null; selecao: boolean; liga?: number; posicao?: number; de?: number; situacao?: string }[];
  campeoes: { competicao: number; campeao: number; vice: number | null }[];
  fases?: string[];
  jogos: [string, number | null, number, number, number, number, number | null, number | null, (number | null)?][];
}

export const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const br = (iso: string) => iso.split('-').reverse().join('/');

/** ordem das fases do jogo (quanto maior, mais longe o clube foi) */
function ordemFase(f: string): number {
  if (/^(Prelim|Pré|Qualif|Decisão da Vaga)/.test(f)) return 0;
  if (f === 'Primeira fase') return 1;
  if (f === 'Fase de grupos' || f === 'Fase de liga' || f === 'Segunda fase') return 2;
  if (f === 'Playoffs' || f === 'Pré-Oitavas') return 2.5;
  if (f === 'Terceira fase') return 3;
  if (f === 'Oitavas') return 4;
  if (f === 'Quartas') return 5;
  if (f === 'Semifinal') return 6;
  if (f.startsWith('Final')) return 7;
  return -1;
}

const DEGRAU_COPA: Record<string, string> = {
  'Primeira fase': 'Primeira Fase', 'Segunda fase': 'Segunda Fase', 'Terceira fase': 'Terceira Fase',
  'Oitavas': 'Oitavas de Final', 'Quartas': 'Quartas de Final', 'Semifinal': 'Semi Final',
};
function degrauInter(f: string): string | null {
  const o = ordemFase(f);
  if (o === 0) return 'Pré Libertadores';
  if (o === 2 || o === 2.5) return 'Fase de Grupos';
  if (o === 4) return 'Oitavas de Final';
  if (o === 5) return 'Quartas de Final';
  if (o === 6) return 'Semi Final';
  if (o === 7) return 'Final';
  return null;
}

export function lerTemporadaBrasfoot(texto: string): TemporadaBrasfoot {
  let t: TJ;
  try {
    t = JSON.parse(texto);
  } catch {
    throw new Error('O arquivo não é um .json válido.');
  }
  if (t?.formato !== 'brasfoot-temporada') throw new Error('Este .json não é uma temporada exportada pelo Brasfoot.');
  if (!(t.versao >= 3) || !t.fases) throw new Error('Arquivo de uma versão antiga do exportador: exporte de novo com o Brasfoot ADM atualizado.');

  const comp = (re: RegExp) => t.competicoes.find((k) => k.pais === 'Brasil' && re.test(norm(k.nome)))?.i ?? -1;
  const compInt = (re: RegExp) => t.competicoes.find((k) => re.test(norm(k.nome)))?.i ?? -1;
  const SA = comp(/serie a$/), SB = comp(/serie b$/), CB = comp(/^copa do brasil$/);
  const LIB = compInt(/libertadores/), SUD = compInt(/sudamericana|sul americana/);
  const campeao = new Map(t.campeoes.map((c) => [c.competicao, c.campeao]));
  const vice = new Map(t.campeoes.map((c) => [c.competicao, c.vice]));
  const fases = t.fases;

  /** jogos do clube na competição, fase mais longe e o último jogo */
  function caminho(ci: number, k: number) {
    if (k < 0) return null;
    const js = t.jogos.filter((j) => j[1] === k && (j[2] === ci || j[3] === ci));
    if (!js.length) return null;
    let fase: string | null = null;
    for (const j of js) {
      const f = j[8] != null ? fases[j[8]] : null;
      if (f && (fase == null || ordemFase(f) >= ordemFase(fase))) fase = f;
    }
    const u = js[js.length - 1];
    const casa = u[2] === ci;
    const gp = casa ? u[4] : u[5], gc = casa ? u[5] : u[4];
    const adv = t.clubes[casa ? u[3] : u[2]]?.nome ?? '?';
    const venceu = campeao.get(k) === ci;
    // ainda vivo: a competição não acabou e o clube está na fase mais adiantada já jogada
    const faseMax = t.jogos.reduce((m, j) => (j[1] === k && j[8] != null ? Math.max(m, ordemFase(fases[j[8]])) : m), -1);
    const acabou = campeao.has(k) || (fase != null && ordemFase(fase) < faseMax);
    const detalhe = venceu ? 'campeão' : `último jogo: ${gp}–${gc} ${gp > gc ? 'sobre o' : gp < gc ? 'para o' : 'com o'} ${adv} · ${br(u[0]).slice(0, 5)}`;
    return { fase, venceu, acabou, detalhe, nome: t.competicoes[k].nome };
  }

  function ler(nomeClube: string): LeituraClube {
    const n = norm(nomeClube);
    const doNome = t.clubes.filter((c) => !c.selecao && norm(c.nome) === n);
    const c = doNome.find((x) => x.pais === 'Brasil') ?? doNome[0];
    if (!c) return { encontrado: false, resultados: {} };
    const r: LeituraClube['resultados'] = {};

    // liga (Série A ou B): rebaixado / campeão / fase do mata-mata / permaneceu
    if (c.liga != null && (c.liga === SA || c.liga === SB)) {
      const p = caminho(c.i, c.liga);
      const pos = c.posicao ? `${c.posicao}º de ${c.de} na liga` : '';
      const emAndamento = !campeao.has(c.liga) && !t.temporadaCompleta;
      if (c.liga === SA) {
        // meta por posição: a da fase de liga; o mata-mata pode melhorar (final = Top 2, semi = Top 4, quartas = Top 6)
        const lugar = c.posicao ?? 99;
        let degrau = lugar <= 2 ? 4 : lugar <= 4 ? 3 : lugar <= 6 ? 2 : 1;
        if (vice.get(c.liga) === c.i || (p?.fase && ordemFase(p.fase) === 7)) degrau = Math.max(degrau, 4);
        else if (p?.fase === 'Semifinal') degrau = Math.max(degrau, 3);
        else if (p?.fase === 'Quartas') degrau = Math.max(degrau, 2);
        const valor = c.situacao === 'Rebaixado' ? 'Rebaixado'
          : p?.venceu || c.situacao === 'Campeão' ? 'Campeão'
          : ['Permanecer', 'Top 6', 'Top 4', 'Top 2'][degrau - 1];
        r.serieA = { valor, origem: t.competicoes[c.liga].nome, detalhe: [pos, p?.fase && ordemFase(p.fase) >= 5 && valor !== 'Campeão' ? p.detalhe : ''].filter(Boolean).join(' · '), emAndamento };
      } else {
        const valor = c.situacao === 'Campeão' || p?.venceu ? 'Campeão' : c.situacao === 'Promovido' ? 'Subir' : 'Não Subir';
        r.serieB = { valor, origem: t.competicoes[c.liga].nome, detalhe: pos, emAndamento };
      }
    }

    const cb = caminho(c.i, CB);
    if (cb?.fase) {
      const valor = cb.venceu ? 'Campeão' : ordemFase(cb.fase) === 7 ? 'Final' : DEGRAU_COPA[cb.fase];
      if (valor) r.copaBrasil = { valor, origem: cb.nome, detalhe: cb.detalhe, emAndamento: !cb.acabou };
    }

    const it = caminho(c.i, LIB) ?? caminho(c.i, SUD);
    if (it?.fase) {
      const valor = it.venceu ? 'Campeão' : degrauInter(it.fase);
      if (valor) r.internacional = { valor, origem: it.nome, detalhe: it.detalhe, emAndamento: !it.acabou };
    }
    return { encontrado: true, resultados: r };
  }

  return { ano: t.ano, dataNoJogo: t.dataNoJogo, completa: !!t.temporadaCompleta, ler };
}

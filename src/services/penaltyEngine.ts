// Gera uma disputa de pênaltis inteira de uma vez, no navegador do admin.
// O resultado é gravado no Firebase e todos assistem à mesma sequência.

export type Resultado = 'gol' | 'defesa' | 'fora' | 'trave';

export interface Cobranca {
  uid: string;
  resultado: Resultado;
  chute: [number, number]; // ponto da cena (320x180) onde a bola termina
  goleiro: -1 | 0 | 1;     // lado do mergulho
  morteSubita: boolean;
}

export interface ResultadoDisputa {
  ordem: string[];
  cobrancas: Cobranca[];
  vencedor: string;
  gols: Record<string, number>;
}

const COBRANCAS_NORMAIS = 5;

function aleatorio(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}
const escolher = <T,>(lista: T[]): T => lista[Math.floor(aleatorio() * lista.length)];

function embaralhar<T>(lista: T[]): T[] {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

function sortearResultado(): Resultado {
  const r = aleatorio();
  if (r < 0.72) return 'gol';
  if (r < 0.9) return 'defesa';
  if (r < 0.96) return 'fora';
  return 'trave';
}

// posição do chute e mergulho coerentes com o resultado
function desenharCobranca(resultado: Resultado): Pick<Cobranca, 'chute' | 'goleiro'> {
  const j = () => Math.round((aleatorio() - 0.5) * 8);
  if (resultado === 'gol') {
    const lado = escolher([-1, 0, 1] as const);
    const alto = aleatorio() < 0.5;
    const goleiro = lado === 0 ? escolher([-1, 1] as const) : escolher([(-lado) as -1 | 1, 0] as const);
    return { chute: [160 + lado * 42 + j(), (alto ? 87 : 108) + j() / 2], goleiro };
  }
  if (resultado === 'defesa') {
    const lado = escolher([-1, 1] as const);
    return { chute: [160 + lado * 36 + j(), 100 + j()], goleiro: lado };
  }
  if (resultado === 'fora') {
    const tipo = escolher(['cima', 'esq', 'dir'] as const);
    const chute: [number, number] = tipo === 'cima' ? [160 + j() * 4, 64] : tipo === 'esq' ? [90, 98 + j()] : [230, 98 + j()];
    return { chute, goleiro: escolher([-1, 0, 1] as const) };
  }
  const tipo = escolher(['esq', 'dir', 'trav'] as const);
  const chute: [number, number] = tipo === 'esq' ? [101, 96] : tipo === 'dir' ? [219, 96] : [160 + j() * 3, 77];
  return { chute, goleiro: escolher([-1, 1] as const) };
}

export function gerarDisputa(participantes: string[]): ResultadoDisputa {
  const ordem = embaralhar(participantes);
  const gols: Record<string, number> = Object.fromEntries(ordem.map(u => [u, 0]));
  const batidas: Record<string, number> = Object.fromEntries(ordem.map(u => [u, 0]));
  const cobrancas: Cobranca[] = [];
  let vivos = [...ordem];

  const bater = (uid: string, morteSubita: boolean) => {
    const resultado = sortearResultado();
    cobrancas.push({ uid, resultado, morteSubita, ...desenharCobranca(resultado) });
    batidas[uid]++;
    if (resultado === 'gol') gols[uid]++;
    return resultado === 'gol';
  };

  // 5 cobranças para cada um; quem não alcança mais o líder sai antes
  for (let r = 0; r < COBRANCAS_NORMAIS && vivos.length > 1; r++) {
    for (const uid of ordem) {
      if (!vivos.includes(uid)) continue;
      bater(uid, false);
      const lider = Math.max(...vivos.map(u => gols[u]));
      vivos = vivos.filter(u => gols[u] + (COBRANCAS_NORMAIS - batidas[u]) >= lider);
      if (vivos.length === 1) break;
    }
  }

  // empate no topo: morte súbita só entre os empatados
  const max = Math.max(...vivos.map(u => gols[u]));
  vivos = vivos.filter(u => gols[u] === max);
  let rodadas = 0;
  while (vivos.length > 1 && rodadas < 30) {
    const acertaram = vivos.filter(u => bater(u, true));
    if (acertaram.length > 0 && acertaram.length < vivos.length) vivos = acertaram;
    rodadas++;
  }
  const vencedor = vivos.length === 1 ? vivos[0] : escolher(vivos);
  return { ordem, cobrancas, vencedor, gols };
}

// placar no formato "5 × 4 × 3", do maior para o menor
export function placarTexto(gols: Record<string, number>): string {
  return Object.values(gols).sort((a, b) => b - a).join(' × ');
}

// tempos da animação (segundos)
export const INTRO_S = 2;
export const COBRANCA_S = 2.6;
export const duracaoMs = (n: number) => Math.round((INTRO_S + n * COBRANCA_S) * 1000);

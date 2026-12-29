// Escolha dos técnicos por candidaturas (até 3 opções) e disputa de pênaltis.
//
// Vale para clubes e para seleções (Euro & Copa América, Copa do Mundo), cada um com o seu processo:
// candidaturas[_ctx]/{uid}  privado: só o próprio técnico e o admin leem (regra do Firestore)
// settings/escolha[_ctx]    público: estado do processo depois que a janela fecha
// disputas/{id}             público: disputa de pênaltis já sorteada
//
// Quem conduz é o navegador do admin: só ele lê todas as candidaturas e grava as rodadas,
// então a 2ª e a 3ª opção de cada técnico só ficam públicas quando a rodada começa.
import { db } from '../firebase';
import {
  collection, doc, getDocs, increment, onSnapshot, runTransaction, serverTimestamp, setDoc, writeBatch, WriteBatch,
} from 'firebase/firestore';
import { gerarDisputa, placarTexto, duracaoMs, Cobranca } from './penaltyEngine';

export const MAX_OPCOES = 3;
export const RODADA_SOBRAS = 4;
export const FASE_CONCLUIDA = 5;

export type ContextoId = 'clubes' | 'euro_copa' | 'world_cup';
interface Contexto {
  colecaoTimes: 'teams' | 'national_teams';
  campoUser: 'teamId' | 'nationalTeamId';
  docEscolha: string;
  colecaoCand: string;
  janela: string;
  contrato: boolean;
}
export const CONTEXTOS: Record<ContextoId, Contexto> = {
  clubes: { colecaoTimes: 'teams', campoUser: 'teamId', docEscolha: 'escolha', colecaoCand: 'candidaturas', janela: 'transferWindowOpen_clubes', contrato: true },
  euro_copa: { colecaoTimes: 'national_teams', campoUser: 'nationalTeamId', docEscolha: 'escolha_euro_copa', colecaoCand: 'candidaturas_euro_copa', janela: 'transferWindowOpen_euro_copa', contrato: false },
  world_cup: { colecaoTimes: 'national_teams', campoUser: 'nationalTeamId', docEscolha: 'escolha_world_cup', colecaoCand: 'candidaturas_world_cup', janela: 'transferWindowOpen_world_cup', contrato: false },
};

export interface Candidatura {
  uid: string;
  opcoes: string[];
  sobra?: string | null;
}

export type StatusLinha = 'direto' | 'pendente' | 'disputa' | 'decidido';

export interface Linha {
  teamId: string;
  candidatos: string[];
  status: StatusLinha;
  vencedor?: string | null;
  disputaId?: string | null;
  placar?: string | null;
  revelarEm?: number | null;
}

export interface TecnicoEscolha {
  nome: string;
  foto: string;
  clube: string | null;
}

export interface EscolhaState {
  ativa: boolean;
  temporada: number;
  fase: number; // 1..3 rodadas, 4 sobras, 5 concluída
  tecnicos: Record<string, TecnicoEscolha>;
  rodadas: Record<string, Linha[]>;
  sobrasAbertas?: boolean;
  disputaAoVivo?: string | null;
}

export interface ParticipanteDisputa {
  uid: string;
  nome: string;
  foto: string;
  cor: string;
  cor2: string;
  num: number;
}

export interface Disputa {
  id: string;
  teamId: string;
  teamNome: string;
  teamLogo: string;
  teamCor: string;
  rodada: number;
  participantes: ParticipanteDisputa[];
  cobrancas: Cobranca[];
  vencedor: string;
  placar: string;
  gols: Record<string, number>;
  inicio: number;
  duracao: number;
}

// times e usuários como o site já os carrega
export interface TimeBasico {
  id: string;
  name: string;
  logoUrl: string;
  color?: string;
  ownerId: string | null;
  isActive?: boolean;
  division?: 'A' | 'B' | 'NONE';
  contractYears?: number;
  defaultContractYears?: number;
  /** técnico → temporada em que não pode voltar (demitido do clube na anterior) */
  demitidos?: Record<string, number>;
}
export interface UsuarioBasico {
  id: string;
  name: string;
  photoURL?: string;
  teamId?: string | null;
  nationalTeamId?: string | null;
}

const escolhaRef = (ctx: ContextoId) => doc(db, 'settings', CONTEXTOS[ctx].docEscolha);
const candRef = (ctx: ContextoId, uid: string) => doc(db, CONTEXTOS[ctx].colecaoCand, uid);
export const colecaoCandidaturas = (ctx: ContextoId) => collection(db, CONTEXTOS[ctx].colecaoCand);

// ---------- técnico ----------

export function ouvirCandidatura(ctx: ContextoId, uid: string, cb: (c: Candidatura | null) => void) {
  return onSnapshot(candRef(ctx, uid), s => cb(s.exists() ? (s.data() as Candidatura) : null), () => cb(null));
}

// Contagem pública de candidaturas por time (sem nomes): settings/contagem_{ctx} = { times: { teamId: n } }
export const contagemRef = (ctx: ContextoId) => doc(db, 'settings', `contagem_${ctx}`);
export type Contagem = Record<string, number>;

export async function salvarOpcoes(ctx: ContextoId, uid: string, opcoes: string[]) {
  const novas = opcoes.slice(0, MAX_OPCOES);
  await runTransaction(db, async (tx) => {
    const atual = await tx.get(candRef(ctx, uid));
    const antigas: string[] = atual.exists() ? (atual.data().opcoes || []) : [];
    const delta: Record<string, ReturnType<typeof increment>> = {};
    antigas.filter(t => !novas.includes(t)).forEach(t => { delta[t] = increment(-1); });
    novas.filter(t => !antigas.includes(t)).forEach(t => { delta[t] = increment(1); });
    tx.set(candRef(ctx, uid), { uid, opcoes: novas, atualizadoEm: serverTimestamp() }, { merge: true });
    if (Object.keys(delta).length) tx.set(contagemRef(ctx), { times: delta }, { merge: true });
  });
}

// o admin recalcula a contagem a partir das candidaturas reais (corrige qualquer desvio)
export function contarCandidaturas(cands: Record<string, Candidatura>): Contagem {
  const c: Contagem = {};
  Object.values(cands).forEach(x => (x.opcoes || []).forEach(t => { c[t] = (c[t] || 0) + 1; }));
  return c;
}
export async function corrigirContagem(ctx: ContextoId, certa: Contagem, publica: Contagem | null) {
  const ids = new Set([...Object.keys(certa), ...Object.keys(publica || {})]);
  const difere = [...ids].some(id => (certa[id] || 0) !== (publica?.[id] || 0));
  if (difere) await setDoc(contagemRef(ctx), { times: certa });
}

export async function salvarSobra(ctx: ContextoId, uid: string, teamId: string | null) {
  await setDoc(candRef(ctx, uid), { uid, sobra: teamId, atualizadoEm: serverTimestamp() }, { merge: true });
}

export function ouvirEscolha(ctx: ContextoId, cb: (e: EscolhaState | null) => void) {
  return onSnapshot(escolhaRef(ctx), s => cb(s.exists() ? (s.data() as EscolhaState) : null));
}

export function ouvirDisputa(id: string, cb: (d: Disputa | null) => void) {
  return onSnapshot(doc(db, 'disputas', id), s => cb(s.exists() ? ({ id: s.id, ...s.data() } as Disputa) : null));
}

// ---------- admin ----------

export async function lerCandidaturas(ctx: ContextoId): Promise<Record<string, Candidatura>> {
  const snap = await getDocs(colecaoCandidaturas(ctx));
  return Object.fromEntries(snap.docs.map(d => [d.id, d.data() as Candidatura]));
}

const clone = (e: EscolhaState): EscolhaState => JSON.parse(JSON.stringify(e));

function atribuir(ctx: ContextoId, batch: WriteBatch, state: EscolhaState, team: TimeBasico, uid: string, users: UsuarioBasico[], temporada: number) {
  const cfg = CONTEXTOS[ctx];
  const u = users.find(x => x.id === uid);
  batch.update(doc(db, cfg.colecaoTimes, team.id), {
    ownerId: uid,
    ownerName: u?.name ?? state.tecnicos[uid]?.nome ?? 'Treinador',
    ownerPhoto: u?.photoURL || null,
    interestedUsers: [],
    ...(cfg.contrato ? { contractStartYear: temporada, contractYears: team.defaultContractYears || team.contractYears || 2 } : {}),
  });
  batch.update(doc(db, 'users', uid), { [cfg.campoUser]: team.id, declaredInterestTeamId: null });
  if (state.tecnicos[uid]) state.tecnicos[uid].clube = team.id;
}

function clubesOcupados(state: EscolhaState, teams: TimeBasico[]): Set<string> {
  const s = new Set(teams.filter(t => t.ownerId).map(t => t.id));
  Object.values(state.tecnicos).forEach(t => t.clube && s.add(t.clube));
  Object.values(state.rodadas).flat().forEach(l => l.status === 'disputa' && s.add(l.teamId));
  return s;
}

export const clubeDisponivel = (t: TimeBasico) => t.isActive !== false && (t.division ?? 'A') !== 'NONE';

// monta a rodada r (1..3 = opção r, 4 = sobras); candidato único leva direto
async function iniciarRodadaInterna(
  ctx: ContextoId, state: EscolhaState, r: number, cands: Record<string, Candidatura>, teams: TimeBasico[], users: UsuarioBasico[],
) {
  const ocupados = clubesOcupados(state, teams);
  const grupos: Record<string, string[]> = {};
  for (const [uid, t] of Object.entries(state.tecnicos)) {
    if (t.clube) continue;
    const c = cands[uid];
    const teamId = r <= MAX_OPCOES ? c?.opcoes?.[r - 1] : c?.sobra;
    const team = teams.find(x => x.id === teamId);
    if (!teamId || !team || !clubeDisponivel(team) || ocupados.has(teamId)) continue;
    if (team.demitidos?.[uid] === state.temporada) continue; // demitido não volta ao clube nesta temporada
    (grupos[teamId] ||= []).push(uid);
  }
  const batch = writeBatch(db);
  const linhas: Linha[] = Object.entries(grupos).map(([teamId, candidatos]) => {
    if (candidatos.length === 1) {
      atribuir(ctx, batch, state, teams.find(t => t.id === teamId)!, candidatos[0], users, state.temporada);
      return { teamId, candidatos, status: 'direto', vencedor: candidatos[0] };
    }
    return { teamId, candidatos, status: 'pendente' };
  });
  state.fase = r;
  state.rodadas[String(r)] = linhas;
  if (r === RODADA_SOBRAS) state.sobrasAbertas = false;
  batch.set(escolhaRef(ctx), state);
  await batch.commit();
}

export async function encerrarJanelaEResolver(ctx: ContextoId, teams: TimeBasico[], users: UsuarioBasico[], temporada: number) {
  const cfg = CONTEXTOS[ctx];
  const cands = await lerCandidaturas(ctx);
  const tecnicos: Record<string, TecnicoEscolha> = {};
  for (const [uid, c] of Object.entries(cands)) {
    const u = users.find(x => x.id === uid);
    if (!u || u[cfg.campoUser] || !c.opcoes?.length) continue;
    tecnicos[uid] = { nome: u.name, foto: u.photoURL || '', clube: null };
  }
  await setDoc(doc(db, 'settings', 'global'), { [cfg.janela]: false }, { merge: true });
  const state: EscolhaState = { ativa: true, temporada, fase: 0, tecnicos, rodadas: {}, disputaAoVivo: null };
  await iniciarRodadaInterna(ctx, state, 1, cands, teams, users);
}

export async function iniciarProximaRodada(ctx: ContextoId, atual: EscolhaState, teams: TimeBasico[], users: UsuarioBasico[]) {
  const state = clone(atual);
  const cands = await lerCandidaturas(ctx);
  await iniciarRodadaInterna(ctx, state, state.fase + 1, cands, teams, users);
}

export async function abrirSobras(ctx: ContextoId, atual: EscolhaState) {
  const state = clone(atual);
  state.fase = RODADA_SOBRAS;
  state.sobrasAbertas = true;
  state.rodadas[String(RODADA_SOBRAS)] = [];
  await setDoc(escolhaRef(ctx), state);
}

export async function resolverSobras(ctx: ContextoId, atual: EscolhaState, teams: TimeBasico[], users: UsuarioBasico[]) {
  const state = clone(atual);
  const cands = await lerCandidaturas(ctx);
  await iniciarRodadaInterna(ctx, state, RODADA_SOBRAS, cands, teams, users);
}

const KITS: [string, string][] = [
  ['#c4302b', '#111111'], ['#1b4fa8', '#0f2f6b'], ['#1f8a4c', '#14603a'], ['#7c3aed', '#4c1d95'],
  ['#0f766e', '#134e4a'], ['#b45309', '#78350f'], ['#be123c', '#881337'], ['#334155', '#0f172a'],
  ['#0369a1', '#0c4a6e'], ['#4d7c0f', '#365314'],
];
const NUMEROS = [10, 7, 9, 11, 8, 19, 99, 17, 23, 5];

export async function iniciarDisputa(ctx: ContextoId, atual: EscolhaState, teamId: string, teams: TimeBasico[]) {
  const state = clone(atual);
  const r = String(state.fase);
  const linha = state.rodadas[r]?.find(l => l.teamId === teamId);
  const team = teams.find(t => t.id === teamId);
  if (!linha || !team || linha.status !== 'pendente') return;

  const res = gerarDisputa(linha.candidatos);
  const participantes: ParticipanteDisputa[] = res.ordem.map((uid, i) => ({
    uid,
    nome: state.tecnicos[uid]?.nome ?? 'Treinador',
    foto: state.tecnicos[uid]?.foto ?? '',
    cor: KITS[i % KITS.length][0],
    cor2: KITS[i % KITS.length][1],
    num: NUMEROS[i % NUMEROS.length],
  }));
  const inicio = Date.now() + 1500; // margem para todos receberem antes do apito
  const duracao = duracaoMs(res.cobrancas.length);
  const ref = doc(collection(db, 'disputas'));
  const disputa: Omit<Disputa, 'id'> = {
    teamId, teamNome: team.name, teamLogo: team.logoUrl, teamCor: team.color || '#334155',
    rodada: state.fase, participantes, cobrancas: res.cobrancas, vencedor: res.vencedor,
    placar: placarTexto(res.gols), gols: res.gols, inicio, duracao,
  };
  Object.assign(linha, {
    status: 'disputa', disputaId: ref.id, vencedor: res.vencedor, placar: disputa.placar, revelarEm: inicio + duracao,
  });
  state.disputaAoVivo = ref.id;
  const batch = writeBatch(db);
  batch.set(ref, { ...disputa, criadaEm: serverTimestamp() });
  batch.set(escolhaRef(ctx), state);
  await batch.commit();
}

// depois que a animação termina, o clube vai para o vencedor
export async function aplicarDisputa(ctx: ContextoId, atual: EscolhaState, teamId: string, teams: TimeBasico[], users: UsuarioBasico[]) {
  const state = clone(atual);
  const linha = Object.values(state.rodadas).flat().find(l => l.teamId === teamId && l.status === 'disputa');
  const team = teams.find(t => t.id === teamId);
  if (!linha || !team || !linha.vencedor) return;
  const batch = writeBatch(db);
  atribuir(ctx, batch, state, team, linha.vencedor, users, state.temporada);
  linha.status = 'decidido';
  if (state.disputaAoVivo === linha.disputaId) state.disputaAoVivo = null;
  batch.set(escolhaRef(ctx), state);
  await batch.commit();
}

export async function concluirEscolha(ctx: ContextoId, atual: EscolhaState) {
  const state = clone(atual);
  state.ativa = false;
  state.fase = FASE_CONCLUIDA;
  state.disputaAoVivo = null;
  const cands = await getDocs(colecaoCandidaturas(ctx));
  const batch = writeBatch(db);
  cands.docs.forEach(d => batch.delete(d.ref));
  batch.delete(contagemRef(ctx));
  batch.set(escolhaRef(ctx), state);
  await batch.commit();
}

// ---------- utilidades da interface ----------

export const rodadaResolvida = (linhas: Linha[] = []) => linhas.every(l => l.status === 'direto' || l.status === 'decidido');

export const semClube = (state: EscolhaState) =>
  Object.entries(state.tecnicos).filter(([, t]) => !t.clube).map(([uid]) => uid);

// contextos com o sistema de candidaturas ligado (clubes, Euro & Copa América e Copa do Mundo)
export const CONTEXTOS_ATIVOS: ContextoId[] = ['clubes', 'euro_copa', 'world_cup'];

const T_CLUBE = {
  um: 'clube', uns: 'clubes', Uns: 'Clubes', nenhum: 'nenhum clube', escolhidos: 'escolhidos', definidos: 'definidos',
  umDos: 'um dos clubes livres', doCard: 'do clube', num: 'num clube', livresUns: 'clubes livres', botao: 'Candidatar',
};
const T_SELECAO = {
  um: 'seleção', uns: 'seleções', Uns: 'Seleções', nenhum: 'nenhuma seleção', escolhidos: 'escolhidas', definidos: 'definidas',
  umDos: 'uma das seleções livres', doCard: 'da seleção', num: 'numa seleção dos grupos', livresUns: 'seleções livres', botao: '+',
};
export const TEXTOS: Record<ContextoId, typeof T_CLUBE> = { clubes: T_CLUBE, euro_copa: T_SELECAO, world_cup: T_SELECAO };

export const NOME_RODADA: Record<number, string> = { 1: '1ª opção', 2: '2ª opção', 3: '3ª opção', 4: 'Sobras' };

// Escolha dos técnicos por candidaturas (até 3 opções) e disputa de pênaltis.
//
// candidaturas/{uid}  privado: só o próprio técnico e o admin leem (regra do Firestore)
// settings/escolha    público: estado do processo depois que a janela fecha
// disputas/{id}       público: disputa de pênaltis já sorteada
//
// Quem conduz é o navegador do admin: só ele lê todas as candidaturas e grava as rodadas,
// então a 2ª e a 3ª opção de cada técnico só ficam públicas quando a rodada começa.
import { db } from '../firebase';
import {
  collection, doc, getDocs, onSnapshot, serverTimestamp, setDoc, writeBatch, WriteBatch,
} from 'firebase/firestore';
import { gerarDisputa, placarTexto, duracaoMs, Cobranca } from './penaltyEngine';

export const MAX_OPCOES = 3;
export const RODADA_SOBRAS = 4;
export const FASE_CONCLUIDA = 5;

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
}
export interface UsuarioBasico {
  id: string;
  name: string;
  photoURL?: string;
  teamId?: string | null;
}

const escolhaRef = () => doc(db, 'settings', 'escolha');
const candRef = (uid: string) => doc(db, 'candidaturas', uid);

// ---------- técnico ----------

export function ouvirCandidatura(uid: string, cb: (c: Candidatura | null) => void) {
  return onSnapshot(candRef(uid), s => cb(s.exists() ? (s.data() as Candidatura) : null), () => cb(null));
}

export async function salvarOpcoes(uid: string, opcoes: string[]) {
  await setDoc(candRef(uid), { uid, opcoes: opcoes.slice(0, MAX_OPCOES), atualizadoEm: serverTimestamp() }, { merge: true });
}

export async function salvarSobra(uid: string, teamId: string | null) {
  await setDoc(candRef(uid), { uid, sobra: teamId, atualizadoEm: serverTimestamp() }, { merge: true });
}

export function ouvirEscolha(cb: (e: EscolhaState | null) => void) {
  return onSnapshot(escolhaRef(), s => cb(s.exists() ? (s.data() as EscolhaState) : null));
}

export function ouvirDisputa(id: string, cb: (d: Disputa | null) => void) {
  return onSnapshot(doc(db, 'disputas', id), s => cb(s.exists() ? ({ id: s.id, ...s.data() } as Disputa) : null));
}

// ---------- admin ----------

export async function lerCandidaturas(): Promise<Record<string, Candidatura>> {
  const snap = await getDocs(collection(db, 'candidaturas'));
  return Object.fromEntries(snap.docs.map(d => [d.id, d.data() as Candidatura]));
}

const clone = (e: EscolhaState): EscolhaState => JSON.parse(JSON.stringify(e));

function atribuir(batch: WriteBatch, state: EscolhaState, team: TimeBasico, uid: string, users: UsuarioBasico[], temporada: number) {
  const u = users.find(x => x.id === uid);
  batch.update(doc(db, 'teams', team.id), {
    ownerId: uid,
    ownerName: u?.name ?? state.tecnicos[uid]?.nome ?? 'Treinador',
    ownerPhoto: u?.photoURL || null,
    interestedUsers: [],
    contractStartYear: temporada,
    contractYears: team.defaultContractYears || team.contractYears || 2,
  });
  batch.update(doc(db, 'users', uid), { teamId: team.id, declaredInterestTeamId: null });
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
  state: EscolhaState, r: number, cands: Record<string, Candidatura>, teams: TimeBasico[], users: UsuarioBasico[],
) {
  const ocupados = clubesOcupados(state, teams);
  const grupos: Record<string, string[]> = {};
  for (const [uid, t] of Object.entries(state.tecnicos)) {
    if (t.clube) continue;
    const c = cands[uid];
    const teamId = r <= MAX_OPCOES ? c?.opcoes?.[r - 1] : c?.sobra;
    const team = teams.find(x => x.id === teamId);
    if (!teamId || !team || !clubeDisponivel(team) || ocupados.has(teamId)) continue;
    (grupos[teamId] ||= []).push(uid);
  }
  const batch = writeBatch(db);
  const linhas: Linha[] = Object.entries(grupos).map(([teamId, candidatos]) => {
    if (candidatos.length === 1) {
      atribuir(batch, state, teams.find(t => t.id === teamId)!, candidatos[0], users, state.temporada);
      return { teamId, candidatos, status: 'direto', vencedor: candidatos[0] };
    }
    return { teamId, candidatos, status: 'pendente' };
  });
  state.fase = r;
  state.rodadas[String(r)] = linhas;
  if (r === RODADA_SOBRAS) state.sobrasAbertas = false;
  batch.set(escolhaRef(), state);
  await batch.commit();
}

export async function encerrarJanelaEResolver(teams: TimeBasico[], users: UsuarioBasico[], temporada: number) {
  const cands = await lerCandidaturas();
  const tecnicos: Record<string, TecnicoEscolha> = {};
  for (const [uid, c] of Object.entries(cands)) {
    const u = users.find(x => x.id === uid);
    if (!u || u.teamId || !c.opcoes?.length) continue;
    tecnicos[uid] = { nome: u.name, foto: u.photoURL || '', clube: null };
  }
  await setDoc(doc(db, 'settings', 'global'), { transferWindowOpen_clubes: false }, { merge: true });
  const state: EscolhaState = { ativa: true, temporada, fase: 0, tecnicos, rodadas: {}, disputaAoVivo: null };
  await iniciarRodadaInterna(state, 1, cands, teams, users);
}

export async function iniciarProximaRodada(atual: EscolhaState, teams: TimeBasico[], users: UsuarioBasico[]) {
  const state = clone(atual);
  const cands = await lerCandidaturas();
  await iniciarRodadaInterna(state, state.fase + 1, cands, teams, users);
}

export async function abrirSobras(atual: EscolhaState) {
  const state = clone(atual);
  state.fase = RODADA_SOBRAS;
  state.sobrasAbertas = true;
  state.rodadas[String(RODADA_SOBRAS)] = [];
  await setDoc(escolhaRef(), state);
}

export async function resolverSobras(atual: EscolhaState, teams: TimeBasico[], users: UsuarioBasico[]) {
  const state = clone(atual);
  const cands = await lerCandidaturas();
  await iniciarRodadaInterna(state, RODADA_SOBRAS, cands, teams, users);
}

const KITS: [string, string][] = [
  ['#c4302b', '#111111'], ['#1b4fa8', '#0f2f6b'], ['#1f8a4c', '#14603a'], ['#7c3aed', '#4c1d95'],
  ['#0f766e', '#134e4a'], ['#b45309', '#78350f'], ['#be123c', '#881337'], ['#334155', '#0f172a'],
  ['#0369a1', '#0c4a6e'], ['#4d7c0f', '#365314'],
];
const NUMEROS = [10, 7, 9, 11, 8, 19, 99, 17, 23, 5];

export async function iniciarDisputa(atual: EscolhaState, teamId: string, teams: TimeBasico[]) {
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
  batch.set(escolhaRef(), state);
  await batch.commit();
}

// depois que a animação termina, o clube vai para o vencedor
export async function aplicarDisputa(atual: EscolhaState, teamId: string, teams: TimeBasico[], users: UsuarioBasico[]) {
  const state = clone(atual);
  const linha = Object.values(state.rodadas).flat().find(l => l.teamId === teamId && l.status === 'disputa');
  const team = teams.find(t => t.id === teamId);
  if (!linha || !team || !linha.vencedor) return;
  const batch = writeBatch(db);
  atribuir(batch, state, team, linha.vencedor, users, state.temporada);
  linha.status = 'decidido';
  if (state.disputaAoVivo === linha.disputaId) state.disputaAoVivo = null;
  batch.set(escolhaRef(), state);
  await batch.commit();
}

export async function concluirEscolha(atual: EscolhaState) {
  const state = clone(atual);
  state.ativa = false;
  state.fase = FASE_CONCLUIDA;
  state.disputaAoVivo = null;
  const cands = await getDocs(collection(db, 'candidaturas'));
  const batch = writeBatch(db);
  cands.docs.forEach(d => batch.delete(d.ref));
  batch.set(escolhaRef(), state);
  await batch.commit();
}

// ---------- utilidades da interface ----------

export const rodadaResolvida = (linhas: Linha[] = []) => linhas.every(l => l.status === 'direto' || l.status === 'decidido');

export const semClube = (state: EscolhaState) =>
  Object.entries(state.tecnicos).filter(([, t]) => !t.clube).map(([uid]) => uid);

export const NOME_RODADA: Record<number, string> = { 1: '1ª opção', 2: '2ª opção', 3: '3ª opção', 4: 'Sobras' };

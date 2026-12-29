import { collection, doc, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';

// Caixinha de presente da CGF: no fim do ano cada técnico escreve uma carta pedindo 2 jogadores.
// Cada jogador só pode ir para um técnico: quem pedir primeiro leva (reserva gravada numa transação).

export type PosCx = 'G' | 'L' | 'Z' | 'M' | 'A';
export interface JogadorCx {
  id: string;
  n: string;      // nome
  p: PosCx;       // posição
  t: 'L' | 'A';   // lenda ou craque de hoje (atual)
  d: string;      // país e época, ou clube e idade
  f: number;      // força
}

export const NOME_POS: Record<PosCx, string> = { G: 'Goleiro', L: 'Lateral', Z: 'Zagueiro', M: 'Meia', A: 'Atacante' };
export const NOME_POS_PLURAL: Record<PosCx, string> = { G: 'Goleiros', L: 'Laterais', Z: 'Zagueiros', M: 'Meias', A: 'Atacantes' };
export const MAX_PEDIDOS = 2;
/** idade com que as lendas entram no elenco */
export const IDADE_LENDA = 22;

export interface CaixinhaConfig {
  ano: number;
  aberta: boolean;
}

export interface Carta {
  uid: string;
  nome: string;
  teamId: string;
  teamName: string;
  ano: number;
  pedidos: JogadorCx[];
  recado: string;
  status: 'enviada' | 'aprovada';
  enviadaEm?: Timestamp;
  atualizadaEm?: Timestamp;
  visto?: boolean;
}

// o nome começa com "candidaturas" para cair na regra secreta: só o próprio técnico e o admin leem
const CARTAS = 'candidaturas_presentes';
const RESERVAS = 'presentes_reservas';
export const configCaixinhaRef = doc(db, 'settings', 'caixinha');
const reservaRef = (ano: number, id: string) => doc(db, RESERVAS, `${ano}_${id}`);

export class JogadorJaPedido extends Error {
  constructor(public nome: string) {
    super(`${nome} já foi pedido por outro técnico`);
  }
}

export function ouvirConfigCaixinha(cb: (c: CaixinhaConfig | null) => void) {
  return onSnapshot(configCaixinhaRef, s => cb(s.exists() ? (s.data() as CaixinhaConfig) : null), () => cb(null));
}

export function ouvirMinhaCarta(uid: string, cb: (c: Carta | null) => void) {
  return onSnapshot(doc(db, CARTAS, uid), s => cb(s.exists() ? (s.data() as Carta) : null), () => cb(null));
}

/** jogadores já reservados no ano: id do jogador → uid de quem pediu */
export function ouvirReservas(ano: number, cb: (r: Record<string, string>) => void) {
  return onSnapshot(query(collection(db, RESERVAS), where('ano', '==', ano)), s => {
    const r: Record<string, string> = {};
    s.docs.forEach(d => {
      const x = d.data();
      if (x.uid) r[x.playerId] = x.uid;
    });
    cb(r);
  }, () => cb({}));
}

/** só o admin consegue ler todas */
export function ouvirCartas(cb: (c: Carta[]) => void) {
  return onSnapshot(collection(db, CARTAS), s => cb(s.docs.map(d => d.data() as Carta)), () => cb([]));
}

export async function enviarCarta(dados: Omit<Carta, 'status' | 'enviadaEm' | 'atualizadaEm' | 'visto'>) {
  const { uid, ano, pedidos } = dados;
  await runTransaction(db, async tx => {
    const cartaRef = doc(db, CARTAS, uid);
    const atual = await tx.get(cartaRef);
    const antes = atual.exists() && atual.data().ano === ano ? (atual.data() as Carta) : null;
    if (antes?.status === 'aprovada') throw new Error('A CGF já respondeu a sua carta.');
    const refs = pedidos.map(p => reservaRef(ano, p.id));
    const snaps = await Promise.all(refs.map(r => tx.get(r)));
    snaps.forEach((s, i) => {
      const dono = s.exists() ? s.data().uid : null;
      if (dono && dono !== uid) throw new JogadorJaPedido(pedidos[i].n);
    });
    // os jogadores que saíram da carta voltam a ficar livres
    for (const p of antes?.pedidos || []) {
      if (!pedidos.some(x => x.id === p.id)) tx.set(reservaRef(ano, p.id), { ano, playerId: p.id, uid: null, em: serverTimestamp() });
    }
    snaps.forEach((s, i) => {
      if (!(s.exists() && s.data().uid === uid)) tx.set(refs[i], { ano, playerId: pedidos[i].id, uid, em: serverTimestamp() });
    });
    tx.set(cartaRef, {
      ...dados,
      status: 'enviada',
      visto: false,
      enviadaEm: antes?.enviadaEm || serverTimestamp(),
      atualizadaEm: serverTimestamp(),
    });
  });
}

export const aprovarCarta = (uid: string) => updateDoc(doc(db, CARTAS, uid), { status: 'aprovada', visto: false });
export const voltarCartaParaEnviada = (uid: string) => updateDoc(doc(db, CARTAS, uid), { status: 'enviada' });
export const marcarPresenteVisto = (uid: string) => updateDoc(doc(db, CARTAS, uid), { visto: true });
export const abrirCaixinha = (ano: number) => setDoc(configCaixinhaRef, { ano, aberta: true });
export const fecharCaixinha = (ano: number) => setDoc(configCaixinhaRef, { ano, aberta: false });

/** .json com as cartas do ano (aprovadas e pendentes), para colocar os jogadores nos clubes do save */
export function baixarPresentes(ano: number, cartas: Carta[]) {
  const presentes = cartas.filter(c => c.ano === ano).map(c => ({
    status: c.status === 'aprovada' ? 'aprovada' : 'pendente',
    tecnico: c.nome,
    clube: c.teamName,
    jogadores: c.pedidos.map(p => ({ nome: p.n, posicao: NOME_POS[p.p], tipo: p.t === 'L' ? 'lenda' : 'atual', origem: p.d, forca: p.f, ...(p.t === 'L' ? { idade: IDADE_LENDA } : {}) })),
  }));
  const blob = new Blob([JSON.stringify({ ano, presentes }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `presentes_cgf_${ano}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

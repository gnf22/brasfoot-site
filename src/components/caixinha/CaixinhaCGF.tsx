import React, { useEffect, useMemo, useState } from 'react';
import Mesa from './Mesa';
import {
  CaixinhaConfig, Carta, IDADE_LENDA, JogadorCx, JogadorJaPedido, MAX_PEDIDOS, NOME_POS, NOME_POS_PLURAL, PosCx,
  enviarCarta, marcarPresenteVisto, ouvirMinhaCarta, ouvirReservas,
} from '../../services/caixinhaService';
import './caixinha.css';

// posição de cada bolinha no campinho (x%, y%), 4-3-3
const BOLINHAS: [PosCx, number, number][] = [
  ['G', 50, 88], ['L', 16, 66], ['Z', 38, 72], ['Z', 62, 72], ['L', 84, 66],
  ['M', 30, 46], ['M', 70, 46], ['M', 50, 36], ['A', 22, 18], ['A', 50, 13], ['A', 78, 18],
];
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

interface Props {
  config: CaixinhaConfig | null;
  uid: string;
  nome: string;
  team: { id: string; name: string } | null;
}

/** Mesinha que fica ao lado do título da Série A. Some quando não há caixinha nem presente. */
const CaixinhaCGF: React.FC<Props> = ({ config, uid, nome, team }) => {
  const [carta, setCarta] = useState<Carta | null>(null);
  const [aberto, setAberto] = useState<'carta' | 'presente' | null>(null);
  useEffect(() => ouvirMinhaCarta(uid, setCarta), [uid]);

  if (!config) return null;
  const minha = carta && carta.ano === config.ano ? carta : null;
  const aprovada = minha?.status === 'aprovada';
  if (!aprovada && (!config.aberta || !team)) return null;
  if (aprovada && minha?.visto && !config.aberta) return null;

  let modo: 'carta' | 'vazia' | 'presente' = 'carta';
  let titulo = 'Carta para a CGF ✉️';
  let texto = 'Clique na mesinha e faça o seu pedido de fim de ano';
  if (aprovada && !minha?.visto) {
    modo = 'presente'; titulo = 'Chegou um presente! 🎁'; texto = 'A CGF respondeu a sua carta. Clique para abrir';
  } else if (aprovada) {
    modo = 'vazia'; titulo = 'Presente recebido ✓'; texto = 'Clique para ver de novo';
  } else if (minha) {
    modo = 'vazia'; titulo = 'Carta enviada ✓'; texto = 'A CGF está lendo as cartas. Clique para reescrever';
  }

  return (
    <>
      <div className={`cx-scene ${modo === 'vazia' ? 'cx-sent' : ''}`} role="button" tabIndex={0}
        onClick={() => setAberto(aprovada ? 'presente' : 'carta')}
        onKeyDown={e => { if (e.key === 'Enter') setAberto(aprovada ? 'presente' : 'carta'); }}>
        <div className="cx-say"><b>{titulo}</b>{texto}</div>
        <Mesa modo={modo} />
      </div>
      {aberto === 'carta' && team && (
        <CartaModal ano={config.ano} uid={uid} nome={nome} team={team} carta={minha} onFechar={() => setAberto(null)} />
      )}
      {aberto === 'presente' && minha && (
        <PresenteModal carta={minha} onFechar={() => { setAberto(null); if (!minha.visto) marcarPresenteVisto(uid).catch(console.error); }} />
      )}
    </>
  );
};

const CartaModal: React.FC<{ ano: number; uid: string; nome: string; team: { id: string; name: string }; carta: Carta | null; onFechar: () => void }> = ({ ano, uid, nome, team, carta, onFechar }) => {
  const [jogadores, setJogadores] = useState<JogadorCx[] | null>(null);
  const [reservas, setReservas] = useState<Record<string, string>>({});
  const [fonte, setFonte] = useState<'L' | 'A'>('L');
  const [pos, setPos] = useState<PosCx>('A');
  const [busca, setBusca] = useState('');
  const [sel, setSel] = useState<JogadorCx[]>(carta?.pedidos || []);
  const [recado, setRecado] = useState(carta?.recado || '');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => { import('../../data/caixinhaJogadores').then(m => setJogadores(m.JOGADORES)); }, []);
  useEffect(() => ouvirReservas(ano, setReservas), [ano]);

  const tomado = (j: JogadorCx) => !!reservas[j.id] && reservas[j.id] !== uid;
  const lista = useMemo(() => {
    const q = norm(busca.trim());
    return (jogadores || []).filter(j => j.t === fonte && j.p === pos && (!q || norm(j.n).includes(q)));
  }, [jogadores, fonte, pos, busca]);

  const escolher = (j: JogadorCx) => {
    if (tomado(j)) return;
    setErro('');
    setSel(s => s.some(x => x.id === j.id) ? s.filter(x => x.id !== j.id) : s.length < MAX_PEDIDOS ? [...s, j] : [s[0], j]);
  };
  // um jogador escolhido que outro técnico pediu antes (e enviou primeiro) sai da carta
  const selTomados = sel.filter(tomado);

  const enviar = async () => {
    if (!sel.length || selTomados.length) return;
    setEnviando(true); setErro('');
    try {
      await enviarCarta({ uid, nome, teamId: team.id, teamName: team.name, ano, pedidos: sel, recado: recado.trim() });
      onFechar();
    } catch (e) {
      setErro(e instanceof JogadorJaPedido ? `${e.nome} acabou de ser pedido por outro técnico, que enviou antes. Escolha outro jogador.` : (e as Error).message || 'Não foi possível enviar a carta.');
    }
    setEnviando(false);
  };

  return (
    <div className="modal-overlay" onClick={onFechar}>
      <div className="modal-content cx-modal cx-wide" onClick={e => e.stopPropagation()}>
        <div className="cx-ico cx-ico-sm"><Mesa modo="carta" /></div>
        <h3 className="cx-h">Carta para a CGF</h3>
        <div className="cx-sub">Escolha {MAX_PEDIDOS} jogadores que você gostaria muito de ter no seu time. Clique numa posição do campinho.</div>
        <div className="cx-rule">⏱️ <span><b>Quem pedir primeiro leva.</b> Cada jogador só pode ir para um técnico. Quem já foi pedido aparece riscado.</span></div>
        <div className="cx-tabs">
          <button className={fonte === 'L' ? 'on' : ''} onClick={() => setFonte('L')}>⭐ Lendas</button>
          <button className={fonte === 'A' ? 'on' : ''} onClick={() => setFonte('A')}>Craques de hoje</button>
        </div>
        <div className="cx-picker">
          <div className="cx-pitch">
            <div className="cx-ln cx-out" /><div className="cx-ln cx-mid" /><div className="cx-ln cx-circ" /><div className="cx-ln cx-box1" /><div className="cx-ln cx-box2" />
            {BOLINHAS.map(([p, x, y], i) => {
              const primeira = BOLINHAS.findIndex(b => b[0] === p) === i;
              return (
                <button key={i} className={`cx-dot ${pos === p ? 'on' : ''} ${primeira && sel.some(s => s.p === p) ? 'has' : ''}`}
                  style={{ left: `${x}%`, top: `${y}%` }} title={NOME_POS_PLURAL[p]} onClick={() => { setPos(p); setBusca(''); }}>
                  <i>{p}</i>
                </button>
              );
            })}
          </div>
          <div className="cx-list">
            <div className="cx-lh">
              <b>{NOME_POS_PLURAL[pos]}</b><small>· {fonte === 'L' ? 'lendas' : 'craques de hoje'}</small>
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar nome" />
            </div>
            <div className="cx-rows">
              {!jogadores && <div className="cx-vazio">Carregando jogadores…</div>}
              {jogadores && !lista.length && <div className="cx-vazio">Ninguém encontrado.</div>}
              {lista.map(j => {
                const t = tomado(j), s = sel.some(x => x.id === j.id);
                return (
                  <div key={j.id} className={`cx-r ${t ? 'taken' : ''} ${s ? 'sel' : ''}`} onClick={() => escolher(j)}>
                    <div className="cx-pn">{j.n}<small>{j.d}{j.t === 'L' ? ` · entra com ${IDADE_LENDA} anos` : ''}</small></div>
                    {t ? <span className="cx-lock">já pedido</span> : <div className="cx-f">{s ? '✓ ' : ''}{j.f}<small>FORÇA</small></div>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="cx-letter">
          Querida CGF,<br />neste fim de ano eu me comportei bem e gostaria muito de ter no meu time:
          <div className="cx-wishes">
            {Array.from({ length: MAX_PEDIDOS }, (_, i) => {
              const j = sel[i];
              if (!j) return <div key={i} className="cx-wsl empty"><b className="n">{i + 1}.</b>Escolha no campinho</div>;
              return (
                <div key={i} className={`cx-wsl ${tomado(j) ? 'bad' : ''}`}>
                  <b className="n">{i + 1}.</b>
                  <div className="cx-pn">{j.n}<small>{NOME_POS[j.p]} · {j.t === 'L' ? 'Lenda' : 'Craque de hoje'}{tomado(j) ? ' · já foi pedido por outro técnico' : ''}</small></div>
                  <span className="x" onClick={() => setSel(s => s.filter(x => x.id !== j.id))}>✕</span>
                </div>
              );
            })}
          </div>
          <textarea className="cx-msg" rows={2} maxLength={300} value={recado} onChange={e => setRecado(e.target.value)} placeholder="Quer dizer mais alguma coisa? (opcional)" />
          <div className="cx-sign">{nome}, técnico do {team.name}</div>
        </div>
        {erro && <div className="cx-err">{erro}</div>}
        <div className="cx-hint">Só a CGF lê a sua carta. Você pode reescrever até ela responder.</div>
        <div className="cx-actions">
          <button className="btn-secondary" onClick={onFechar}>Cancelar</button>
          <button className="btn-primary" disabled={!sel.length || !!selTomados.length || enviando} onClick={enviar}>
            {enviando ? 'Enviando…' : carta ? '✉️ Reenviar carta' : '✉️ Enviar carta'}
          </button>
        </div>
      </div>
    </div>
  );
};

const PresenteModal: React.FC<{ carta: Carta; onFechar: () => void }> = ({ carta, onFechar }) => (
  <div className="modal-overlay" onClick={onFechar}>
    <div className="modal-content cx-modal cx-gift" onClick={e => e.stopPropagation()}>
      <div className="cx-ico"><Mesa modo="presente" /></div>
      <h3 className="cx-h" style={{ color: '#10b981' }}>A CGF atendeu o seu pedido!</h3>
      <div className="cx-sub">Os jogadores vão para o elenco do {carta.teamName}.</div>
      <div className="cx-gifts">
        {carta.pedidos.map(j => (
          <div key={j.id} className="cx-g">
            <span className={`cx-kind ${j.t === 'L' ? 'le' : 'at'}`}>{j.t === 'L' ? 'LENDA' : 'CRAQUE DE HOJE'}</span>
            <div className="n">{j.n}</div>
            <div className="d">{NOME_POS[j.p]} · {j.t === 'L' ? `${IDADE_LENDA} anos · ` : ''}força {j.f}<br />{j.d}</div>
          </div>
        ))}
      </div>
      <div className="cx-actions"><button className="btn-primary cx-green" onClick={onFechar}>Obrigado, CGF!</button></div>
    </div>
  </div>
);

export default CaixinhaCGF;

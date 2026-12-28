import React, { useEffect, useState } from 'react';
import Mesa from './Mesa';
import {
  CaixinhaConfig, Carta, abrirCaixinha, aprovarCarta, baixarPresentes, fecharCaixinha, ouvirCartas, voltarCartaParaEnviada,
} from '../../services/caixinhaService';
import './caixinha.css';

interface Props {
  config: CaixinhaConfig | null;
  anoTemporada: number;
  teams: { id: string; name: string; logoUrl?: string; ownerId: string | null; ownerName: string | null }[];
  onFechar: () => void;
}

const quando = (c: Carta) => {
  const d = c.enviadaEm?.toDate?.();
  return d ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' ·') : '';
};

/** Só o admin: abre e fecha a caixinha, lê as cartas em ordem de chegada e aprova os presentes. */
const CartasAdminModal: React.FC<Props> = ({ config, anoTemporada, teams, onFechar }) => {
  const [cartas, setCartas] = useState<Carta[]>([]);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => ouvirCartas(setCartas), []);

  const ano = config?.ano ?? anoTemporada;
  const doAno = cartas.filter(c => c.ano === ano)
    .sort((a, b) => (a.enviadaEm?.toMillis?.() ?? 0) - (b.enviadaEm?.toMillis?.() ?? 0));
  const comCarta = new Set(doAno.map(c => c.uid));
  const faltam = teams.filter(t => t.ownerId && !comCarta.has(t.ownerId));
  const pendentes = doAno.filter(c => c.status !== 'aprovada');
  const logo = (teamId: string) => teams.find(t => t.id === teamId)?.logoUrl;

  const fazer = async (f: () => Promise<unknown>) => {
    setOcupado(true);
    try { await f(); } catch (e) { console.error(e); alert('Não foi possível gravar. Tente de novo.'); }
    setOcupado(false);
  };

  return (
    <div className="modal-overlay" onClick={onFechar}>
      <div className="modal-content cx-modal cx-admin" onClick={e => e.stopPropagation()}>
        <div className="cx-ico cx-ico-sm"><Mesa modo={config?.aberta ? 'carta' : 'vazia'} /></div>
        <h3 className="cx-h">Caixinha de presente da CGF</h3>
        <div className="cx-sub">
          {config?.aberta
            ? <>Caixinha <b>aberta</b>. {doAno.length} de {doAno.length + faltam.length} técnicos escreveram. As cartas aparecem em ordem de chegada.</>
            : config ? <>Caixinha <b>fechada</b>. Os técnicos não podem mais escrever.</> : <>A caixinha ainda não foi aberta.</>}
        </div>
        <div className="cx-admin-bar">
          {config?.aberta
            ? <button className="btn-secondary" disabled={ocupado} onClick={() => fazer(() => fecharCaixinha(ano))}>🔒 Fechar caixinha</button>
            : <button className="btn-primary" disabled={ocupado} onClick={() => fazer(() => abrirCaixinha(config?.ano ?? anoTemporada))}>🎁 Abrir caixinha {config ? '' : `(${anoTemporada})`}</button>}
          <button className="btn-secondary" disabled={!doAno.some(c => c.status === 'aprovada')} onClick={() => baixarPresentes(ano, doAno)} title="Para eu colocar os jogadores nos clubes do save">⬇ Baixar presentes (.json)</button>
        </div>
        <div className="cx-cartas">
          {doAno.map(c => (
            <div key={c.uid} className="cx-c">
              {logo(c.teamId) && <img className="crest" src={logo(c.teamId)} alt="" />}
              <div className="q">
                <b>{c.nome}</b> · {c.teamName}
                <small>{c.pedidos.map((p, i) => `${i + 1}. ${p.n} (${p.t === 'L' ? 'lenda' : 'atual'}, ${p.f})`).join('  ·  ')}</small>
                {c.recado && <small className="rec">“{c.recado}”</small>}
              </div>
              <span className="st">
                <span className="when">{quando(c)}</span>
                {c.status === 'aprovada'
                  ? <button className="btn-secondary btn-small" disabled={ocupado} onClick={() => fazer(() => voltarCartaParaEnviada(c.uid))} title="Desfazer a aprovação">✓ Aprovada</button>
                  : <button className="btn-primary btn-small" disabled={ocupado} onClick={() => fazer(() => aprovarCarta(c.uid))}>Aprovar</button>}
              </span>
            </div>
          ))}
          {faltam.map(t => (
            <div key={t.id} className="cx-c no">
              {t.logoUrl && <img className="crest" src={t.logoUrl} alt="" />}
              <div className="q"><b>{t.ownerName}</b> · {t.name}<small>Ainda não escreveu</small></div>
            </div>
          ))}
        </div>
        <div className="cx-actions">
          <button className="btn-secondary" onClick={onFechar}>Fechar</button>
          <button className="btn-primary cx-green" disabled={!pendentes.length || ocupado}
            onClick={() => fazer(() => Promise.all(pendentes.map(c => aprovarCarta(c.uid))))}>
            🎁 Aprovar e entregar {pendentes.length ? `(${pendentes.length})` : ''}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CartasAdminModal;

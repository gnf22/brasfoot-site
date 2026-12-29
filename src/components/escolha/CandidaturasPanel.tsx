import React, { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { CONTEXTOS, Candidatura, ContextoId, MAX_OPCOES, TEXTOS, TimeBasico, UsuarioBasico, colecaoCandidaturas, contarCandidaturas, corrigirContagem, salvarOpcoes } from '../../services/escolhaService';
import { contagemCaches } from '../../services/cacheService';
import Av from './Av';
import './escolha.css';

interface Props {
  ctx: ContextoId;
  uid: string;
  temClube: boolean;
  atualNome?: string; // time que o técnico já treina (explica por que não pode se candidatar)
  opcoes: string[];
  teams: (TimeBasico & { clubStatus?: string })[];
  users: UsuarioBasico[];
  isAdmin: boolean;
  processando: boolean;
  onEncerrar: () => void;
}

const COR_STATUS: Record<string, string> = { Grande: '#3b82f6', Médio: '#10b981', Pequeno: '#64748b' };

const CandidaturasPanel: React.FC<Props> = ({ ctx, uid, temClube, atualNome, opcoes, teams, users, isAdmin, processando, onEncerrar }) => {
  const [enviadas, setEnviadas] = useState<Record<string, Candidatura>>({});
  const T = TEXTOS[ctx];
  const campo = CONTEXTOS[ctx].campoUser;

  // só o admin pode ler as candidaturas dos outros (para saber quem falta)
  useEffect(() => {
    if (!isAdmin) return;
    return onSnapshot(colecaoCandidaturas(ctx), s =>
      setEnviadas(Object.fromEntries(s.docs.map(d => [d.id, d.data() as Candidatura]))));
  }, [isAdmin, ctx]);

  // o navegador do admin mantém a contagem pública certa
  const [publica, setPublica] = useState<Record<string, number> | null>(null);
  useEffect(() => (isAdmin ? contagemCaches[ctx].subscribe(setPublica) : undefined), [isAdmin, ctx]);
  useEffect(() => {
    if (!isAdmin || publica === null) return;
    corrigirContagem(ctx, contarCandidaturas(enviadas), publica).catch(console.error);
  }, [isAdmin, ctx, enviadas, publica]);

  // só o admin: quem se candidatou a cada time
  const porTime: Record<string, { uid: string; nome: string; foto?: string; ordem: number }[]> = {};
  if (isAdmin) {
    Object.entries(enviadas).forEach(([u, c]) => (c.opcoes || []).forEach((t, i) => {
      const us = users.find(x => x.id === u);
      (porTime[t] ||= []).push({ uid: u, nome: us?.name ?? '—', foto: us?.photoURL, ordem: i + 1 });
    }));
    Object.values(porTime).forEach(l => l.sort((a, b) => a.ordem - b.ordem));
  }
  const timesComCand = Object.keys(porTime)
    .map(id => teams.find(t => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t)
    .sort((a, b) => porTime[b.id].length - porTime[a.id].length || a.name.localeCompare(b.name));

  const mover = (i: number, d: number) => {
    const l = [...opcoes];
    [l[i], l[i + d]] = [l[i + d], l[i]];
    salvarOpcoes(ctx, uid, l);
  };
  const retirar = (i: number) => salvarOpcoes(ctx, uid, opcoes.filter((_, k) => k !== i));

  const livres = users.filter(u => !u[campo]);
  const enviaram = livres.filter(u => enviadas[u.id]?.opcoes?.length);
  const faltam = livres.filter(u => !enviadas[u.id]?.opcoes?.length);

  return (
    <>
      {isAdmin && (
        <div className="esc-admin">
          <b>Admin</b>
          <span>
            {enviaram.length} de {livres.length} técnicos sem {T.um} já enviaram candidatura.
            {faltam.length > 0 && <> Falta{faltam.length > 1 ? 'm' : ''}: {faltam.map(u => u.name).join(', ')}.</>}
          </span>
          <button className="btn-primary" disabled={processando} onClick={onEncerrar}>
            Encerrar janela e resolver
          </button>
        </div>
      )}

      {isAdmin && timesComCand.length > 0 && (
        <div className="esc-card">
          <div className="esc-h"><div>
            <h2>Candidaturas por {T.um}</h2>
            <p>Só você vê os nomes. Os técnicos veem apenas o número de candidaturas em cada card.</p>
          </div></div>
          <div className="esc-quem">
            {timesComCand.map(t => (
              <div key={t.id} className="esc-quem-l" style={{ '--c': t.color || '#334155' } as React.CSSProperties}>
                <img src={t.logoUrl} alt="" />
                <b>{t.name}</b>
                <span className="n">{porTime[t.id].length}</span>
                <div className="q">
                  {porTime[t.id].map(p => (
                    <span key={p.uid} className="esc-cand"><Av id={p.uid} nome={p.nome} foto={p.foto} />{p.nome} <small>{p.ordem}ª</small></span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {temClube && (
        <div className="esc-card">
          <div className="esc-h">
            <div>
              <h2>Suas candidaturas</h2>
              <p>Você já é técnico {atualNome ? <>de <b>{atualNome}</b></> : T.num}. Quem já treina {T.um === 'seleção' ? 'uma seleção' : 'um clube'} não se candidata a outr{T.um === 'seleção' ? 'a' : 'o'}: para concorrer, é preciso deixar o cargo antes.</p>
            </div>
          </div>
        </div>
      )}

      {!temClube && (
        <div className="esc-card">
          <div className="esc-h">
            <div>
              <h2>Suas candidaturas</h2>
              <p>Escolha até {MAX_OPCOES} {T.livresUns}, em ordem de preferência. Ninguém vê as suas escolhas até a janela fechar.</p>
            </div>
            <div className="esc-cnt"><b>{opcoes.length} de {MAX_OPCOES}</b>opções escolhidas</div>
          </div>
          <div className="esc-slots">
            {Array.from({ length: MAX_OPCOES }).map((_, i) => {
              const t = teams.find(x => x.id === opcoes[i]);
              if (!t) {
                return (
                  <div key={i} className="esc-slot vazio">
                    <div className="esc-ord"><b>{i + 1}ª</b><small>OPÇÃO</small></div>
                    <div className="txt">Livre. Clique em <b>{T.botao}</b> {T.num} abaixo para usar como {i + 1}ª opção.</div>
                  </div>
                );
              }
              return (
                <div key={i} className="esc-slot" style={{ '--c': t.color || '#334155' } as React.CSSProperties}>
                  <div className="esc-ord"><b>{i + 1}ª</b><small>OPÇÃO</small></div>
                  <img src={t.logoUrl} alt="" />
                  <div className="nm">
                    {t.name}
                    {t.ownerId && t.ownerId !== uid && (
                      <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#b45309' }}>já tem técnico · esta opção será pulada</div>
                    )}
                    {t.clubStatus && (
                      <div><span style={{ background: COR_STATUS[t.clubStatus] || '#64748b', color: '#fff', padding: '2px 8px', borderRadius: 10, fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase' }}>{t.clubStatus}</span></div>
                    )}
                  </div>
                  <div className="esc-act">
                    <button disabled={i === 0} onClick={() => mover(i, -1)} title="Subir">▲</button>
                    <button disabled={i === opcoes.length - 1} onClick={() => mover(i, 1)} title="Descer">▼</button>
                    <button onClick={() => retirar(i)} title="Retirar">✕</button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="esc-how">
            <b>Como é decidido:</b> 1ª opção de todos primeiro <i>→</i> quem for o único candidato leva direto <i>→</i> mais de um disputa pênaltis <i>→</i> quem perder passa para a 2ª opção, depois para a 3ª <i>→</i> quem ficar sem {T.um} escolhe entre as sobras
          </div>
        </div>
      )}
    </>
  );
};

export default CandidaturasPanel;

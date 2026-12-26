import React, { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { CONTEXTOS, Candidatura, ContextoId, MAX_OPCOES, TEXTOS, TimeBasico, UsuarioBasico, colecaoCandidaturas, salvarOpcoes } from '../../services/escolhaService';
import './escolha.css';

interface Props {
  ctx: ContextoId;
  uid: string;
  temClube: boolean;
  opcoes: string[];
  teams: (TimeBasico & { clubStatus?: string })[];
  users: UsuarioBasico[];
  isAdmin: boolean;
  processando: boolean;
  onEncerrar: () => void;
}

const COR_STATUS: Record<string, string> = { Grande: '#3b82f6', Médio: '#10b981', Pequeno: '#64748b' };

const CandidaturasPanel: React.FC<Props> = ({ ctx, uid, temClube, opcoes, teams, users, isAdmin, processando, onEncerrar }) => {
  const [enviadas, setEnviadas] = useState<Record<string, Candidatura>>({});
  const T = TEXTOS[ctx];
  const campo = CONTEXTOS[ctx].campoUser;

  // só o admin pode ler as candidaturas dos outros (para saber quem falta)
  useEffect(() => {
    if (!isAdmin) return;
    return onSnapshot(colecaoCandidaturas(ctx), s =>
      setEnviadas(Object.fromEntries(s.docs.map(d => [d.id, d.data() as Candidatura]))));
  }, [isAdmin, ctx]);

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

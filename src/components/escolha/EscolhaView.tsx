import React, { useEffect, useRef, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import {
  Candidatura, ContextoId, Disputa, TEXTOS, colecaoCandidaturas, EscolhaState, Linha, NOME_RODADA, RODADA_SOBRAS, TimeBasico, UsuarioBasico,
  abrirSobras, aplicarDisputa, clubeDisponivel, concluirEscolha, iniciarDisputa, iniciarProximaRodada,
  ouvirDisputa, resolverSobras, rodadaResolvida, semClube, MAX_OPCOES,
} from '../../services/escolhaService';
import PenaltyShootout from './PenaltyShootout';
import Av from './Av';
import './escolha.css';

interface Props {
  ctx: ContextoId;
  escolha: EscolhaState;
  teams: (TimeBasico & { clubStatus?: string })[];
  users: UsuarioBasico[];
  isAdmin: boolean;
  uid: string;
  minhaSobra: string | null;
}

const EscolhaView: React.FC<Props> = ({ ctx, escolha, teams, users, isAdmin, uid, minhaSobra }) => {
  const [agora, setAgora] = useState(Date.now());
  const [ocupado, setOcupado] = useState(false);
  const [ver, setVer] = useState<{ id: string; replay: boolean; inicio?: number } | null>(null);
  const [disputa, setDisputa] = useState<Disputa | null>(null);
  const [cands, setCands] = useState<Record<string, Candidatura>>({});
  const aplicando = useRef(new Set<string>());
  const T = TEXTOS[ctx];

  useEffect(() => { const i = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(i); }, []);

  useEffect(() => {
    if (!ver) { setDisputa(null); return; }
    return ouvirDisputa(ver.id, setDisputa);
  }, [ver]);

  // o admin acompanha quem já escolheu nas sobras
  useEffect(() => {
    if (!isAdmin || !escolha.sobrasAbertas) return;
    return onSnapshot(colecaoCandidaturas(ctx), s =>
      setCands(Object.fromEntries(s.docs.map(d => [d.id, d.data() as Candidatura]))));
  }, [isAdmin, escolha.sobrasAbertas, ctx]);

  const executar = async (fn: () => Promise<unknown>) => {
    setOcupado(true);
    try { await fn(); } catch (e) { console.error(e); alert('Não foi possível concluir. Veja o console.'); }
    setOcupado(false);
  };

  // terminada a animação, o navegador do admin entrega o clube ao vencedor
  useEffect(() => {
    if (!isAdmin) return;
    Object.values(escolha.rodadas).flat().forEach(l => {
      if (l.status === 'disputa' && l.revelarEm && agora >= l.revelarEm && !aplicando.current.has(l.teamId)) {
        aplicando.current.add(l.teamId);
        aplicarDisputa(ctx, escolha, l.teamId, teams, users).catch(console.error);
      }
    });
  }, [agora, escolha, isAdmin, teams, users, ctx]);

  const time = (id: string) => teams.find(t => t.id === id);
  const tec = (id: string) => escolha.tecnicos[id] ?? { nome: users.find(u => u.id === id)?.name ?? '—', foto: '', clube: null };
  const revelado = (l: Linha) => l.status === 'direto' || l.status === 'decidido' || (l.status === 'disputa' && !!l.revelarEm && agora >= l.revelarEm);
  const fase = escolha.fase;
  const linhasFase = escolha.rodadas[String(fase)] || [];
  const resolvida = rodadaResolvida(linhasFase) && !(fase === RODADA_SOBRAS && escolha.sobrasAbertas);
  const restantes = semClube(escolha);
  const souRestante = restantes.includes(uid);

  const resultado = (l: Linha) => {
    if (l.status === 'pendente') {
      return isAdmin
        ? <><span className="esc-wait">{l.candidatos.length} candidatos</span>
            <button className="btn-primary" disabled={ocupado || !!escolha.disputaAoVivo} onClick={() => executar(() => iniciarDisputa(ctx, escolha, l.teamId, teams))}>Iniciar pênaltis</button></>
        : <span className="esc-wait">Pênaltis em breve · {l.candidatos.length} candidatos</span>;
    }
    if (l.status === 'disputa' && !revelado(l)) {
      return <><span className="esc-live"><i />Ao vivo</span>
        <button className="btn-secondary" onClick={() => setVer({ id: l.disputaId!, replay: false })}>Assistir</button></>;
    }
    const v = tec(l.vencedor!);
    return <>
      <span className="esc-ok"><Av id={l.vencedor!} nome={v.nome} foto={v.foto} />{v.nome} <small>· {l.status === 'direto' ? 'único candidato' : `pênaltis ${l.placar}`}</small></span>
      {l.disputaId && <button className="btn-secondary" onClick={() => setVer({ id: l.disputaId!, replay: true, inicio: Date.now() })}>Rever</button>}
    </>;
  };

  const passos = [1, 2, 3, 4].map(n => {
    const linhas = escolha.rodadas[String(n)];
    const estado = n < fase || (n === fase && resolvida) ? 'feito' : n === fase ? 'agora' : '';
    const desc = !linhas ? 'se necessário'
      : n === fase && escolha.sobrasAbertas ? 'escolhendo'
      : linhas.length === 0 ? T.nenhum
      : `${linhas.filter(revelado).length} de ${linhas.length} ${T.uns} ${T.definidos}`;
    return { n, estado, desc };
  });

  const clubesJanela = teams.filter(t => clubeDisponivel(t) && (!t.ownerId || Object.values(escolha.tecnicos).some(x => x.clube === t.id)));
  const emDisputa = new Set(Object.values(escolha.rodadas).flat().filter(l => l.status === 'pendente' || (l.status === 'disputa' && !revelado(l))).map(l => l.teamId));

  const proximaEtapa = () => {
    if (!resolvida) return null;
    if (restantes.length === 0 || (fase === RODADA_SOBRAS && !escolha.sobrasAbertas)) {
      return { texto: restantes.length === 0 ? `Todos os técnicos têm ${T.um}.` : `${restantes.length} técnico(s) ficaram sem ${T.um}.`, botao: 'Concluir escolha', fn: () => concluirEscolha(ctx, escolha) };
    }
    if (fase < MAX_OPCOES) return { texto: null, botao: `Iniciar rodada ${fase + 1}`, fn: () => iniciarProximaRodada(ctx, escolha, teams, users) };
    return { texto: null, botao: 'Abrir sobras', fn: () => abrirSobras(ctx, escolha) };
  };
  const prox = proximaEtapa();
  const nomes = (ids: string[]) => ids.map(id => tec(id).nome).join(', ');

  return (
    <>
      <div className="esc-layout">
        <div className="esc-card">
          <div className="esc-h"><div>
            <h2>Escolha dos técnicos</h2>
            <p>As opções de cada rodada só aparecem quando a rodada começa.</p>
          </div></div>
          <div className="esc-steps">
            {passos.map(p => (
              <div key={p.n} className={`esc-step ${p.estado}`}><b>{p.n <= 3 ? `Rodada ${p.n} · ` : ''}{NOME_RODADA[p.n]}</b>{p.desc}</div>
            ))}
          </div>

          {Object.keys(escolha.rodadas).sort().map(r => {
            const linhas = escolha.rodadas[r];
            const n = Number(r);
            return (
              <div key={r} className="esc-round">
                <div className="esc-rh"><h3>{n <= 3 ? `Rodada ${n}` : 'Sobras'}</h3><span>{n <= 3 ? `${T.uns} ${T.escolhidos} como ${n}ª opção` : `${T.uns} que sobraram livres`}</span></div>
                {n === RODADA_SOBRAS && escolha.sobrasAbertas ? (
                  <div className="esc-pend">
                    <span><b>{nomes(restantes)}</b> {restantes.length > 1 ? 'escolhem' : 'escolhe'} agora {T.umDos}, no botão do card {T.doCard}.
                      {souRestante && <> Sua escolha: <b>{minhaSobra ? time(minhaSobra)?.name : 'nenhuma ainda'}</b>.</>}
                      {isAdmin && <> {restantes.filter(u => cands[u]?.sobra).length} de {restantes.length} já escolheram.</>}
                    </span>
                    {isAdmin && <button className="btn-primary" disabled={ocupado} onClick={() => executar(() => resolverSobras(ctx, escolha, teams, users))}>Resolver sobras</button>}
                  </div>
                ) : linhas.length === 0 ? (
                  <div className="esc-pend">{T.nenhum.replace(/^n/, 'N')} nesta rodada: as opções dos técnicos restantes já tinham dono.</div>
                ) : linhas.map(l => {
                  const t = time(l.teamId);
                  const rev = revelado(l);
                  return (
                    <div key={l.teamId} className="esc-row" style={{ '--c': t?.color || '#334155' } as React.CSSProperties}>
                      <img className="crest" src={t?.logoUrl} alt="" />
                      <div className="cn">{t?.name ?? '—'}</div>
                      <div className="esc-cands">
                        {l.candidatos.map(c => (
                          <span key={c} className={`esc-cand ${rev && l.vencedor !== c ? 'perdeu' : ''}`}><Av id={c} nome={tec(c).nome} foto={tec(c).foto} />{tec(c).nome}</span>
                        ))}
                      </div>
                      <div className="esc-res">{resultado(l)}</div>
                    </div>
                  );
                })}
              </div>
            );
          })}

          {prox && (
            <div className="esc-round">
              <div className="esc-pend">
                <span>
                  {prox.texto ?? <>{restantes.length > 0 ? <><b>{nomes(restantes)}</b> {restantes.length > 1 ? 'seguem' : 'segue'} sem {T.um}.</> : null}</>}
                  {!isAdmin && ' Aguardando o admin.'}
                </span>
                {isAdmin && <button className="btn-primary" disabled={ocupado} onClick={() => executar(prox.fn)}>{prox.botao}</button>}
              </div>
            </div>
          )}
        </div>

        <div className="esc-card esc-aside">
          <h4>{T.uns.toUpperCase()} DA JANELA</h4>
          {clubesJanela.map(t => {
            const dono = Object.entries(escolha.tecnicos).find(([, x]) => x.clube === t.id);
            const linhaViva = emDisputa.has(t.id);
            return (
              <div key={t.id} className="esc-li">
                <img src={t.logoUrl} alt="" />{t.name}
                <span className="r">{dono && !linhaViva ? <><Av id={dono[0]} nome={dono[1].nome} foto={dono[1].foto} size={20} />{dono[1].nome}</> : linhaViva ? 'em disputa' : 'livre'}</span>
              </div>
            );
          })}
          <div className="esc-note">Os pênaltis são iniciados pelo admin e todos assistem ao vivo. Cada resultado fica salvo aqui e pode ser revisto.</div>
        </div>
      </div>

      {ver && disputa && (
        <PenaltyShootout disputa={disputa} aoVivo={!ver.replay} inicio={ver.inicio ?? disputa.inicio} onClose={() => setVer(null)} />
      )}
    </>
  );
};

export default EscolhaView;

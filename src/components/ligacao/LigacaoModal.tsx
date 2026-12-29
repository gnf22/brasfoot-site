import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, updateDoc, deleteField } from 'firebase/firestore';
import { db } from '../../firebase';
import { UserData } from '../../services/userService';
import { salvarOpcoes, salvarSobra } from '../../services/escolhaService';
import MesaTelefone, { CelularEmLigacao } from './MesaTelefone';
import '../caixinha/caixinha.css';
import './ligacao.css';

// Ligação especial de um clube para um técnico (users/{uid}.ligacao).
// Só aparece para quem tem o campo gravado no próprio documento.
// Fica na mesinha ao lado do título da Série A, no mesmo estilo da Caixinha da CGF.

interface Props {
  userData: UserData;
  team: { id: string; name: string; logoUrl: string; color?: string };
  temporada: number;
}

type Fase = 'conversa' | 'contrato' | 'assinando' | 'assinado' | 'recusar';

const primeiroNome = (n: string) => n.replace(/^(mr|sr|dr)\.?\s+/i, '').split(' ')[0];

/** Toque de telefone antigo (sintetizado); só soa depois que a página recebe um clique. */
function useToque(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;
    let ctx: AudioContext | null = null;
    let parar = false;
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      ctx = new Ctx();
    } catch { return; }
    const c = ctx!;
    const toque = () => {
      if (parar || c.state !== 'running') return;
      const t0 = c.currentTime;
      for (let i = 0; i < 2; i++) {
        const a = c.createOscillator(), b = c.createOscillator(), g = c.createGain();
        a.frequency.value = 440; b.frequency.value = 480;
        const s = t0 + i * 0.5;
        g.gain.setValueAtTime(0, s);
        g.gain.linearRampToValueAtTime(0.05, s + 0.02);
        g.gain.setValueAtTime(0.05, s + 0.38);
        g.gain.linearRampToValueAtTime(0, s + 0.4);
        a.connect(g); b.connect(g); g.connect(c.destination);
        a.start(s); b.start(s); a.stop(s + 0.42); b.stop(s + 0.42);
      }
    };
    const liberar = () => { c.resume().then(toque).catch(() => {}); };
    document.addEventListener('pointerdown', liberar, { once: true });
    toque();
    const id = window.setInterval(toque, 4000);
    return () => {
      parar = true;
      window.clearInterval(id);
      document.removeEventListener('pointerdown', liberar);
      c.close().catch(() => {});
    };
  }, [ativo]);
}

const LigacaoCGF: React.FC<Props> = ({ userData, team, temporada }) => {
  const [aberto, setAberto] = useState(false);
  useToque(!aberto);
  return (
    <>
      <div className="cx-scene lig-scene" role="button" tabIndex={0}
        onClick={() => setAberto(true)}
        onKeyDown={e => { if (e.key === 'Enter') setAberto(true); }}>
        <div className="cx-say lig-say"><b>📱 Celular tocando!</b>O {team.name} está ligando. Clique para atender</div>
        <MesaTelefone logo={team.logoUrl} cor={userData.ligacao?.cor || team.color} />
      </div>
      {aberto && <LigacaoModal userData={userData} team={team} temporada={temporada} onFechar={() => setAberto(false)} />}
    </>
  );
};

const LigacaoModal: React.FC<Props & { onFechar: () => void }> = ({ userData, team, temporada, onFechar }) => {
  const lig = userData.ligacao!;
  const [fase, setFase] = useState<Fase>('conversa');
  const [visiveis, setVisiveis] = useState(0);
  const [seg, setSeg] = useState(0);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const fimFalas = useRef<HTMLDivElement | null>(null);
  // o botão de assinar só libera um instante depois de o contrato abrir (evita assinar sem ver)
  const [podeAssinar, setPodeAssinar] = useState(false);
  useEffect(() => {
    if (fase !== 'contrato') { setPodeAssinar(false); return; }
    const id = window.setTimeout(() => setPodeAssinar(true), 1500);
    return () => window.clearTimeout(id);
  }, [fase]);

  const nome = primeiroNome(userData.name);
  const assinatura = lig.assinatura || userData.name;
  const clube = lig.nomeOficial || team.name;
  const fim = temporada + lig.years - 1;
  // 'renovacao': ele já é o técnico e o contrato venceu; 'retorno' (padrão): o clube o quer de volta
  const renovacao = lig.tipo === 'renovacao';

  const falas = useMemo(() => lig.falas && lig.falas.length ? lig.falas : renovacao ? [
    `Alô, ${nome}? Aqui é a presidência do ${team.name}.`,
    'O seu contrato acabou, e a diretoria não quer nem ouvir falar em outro técnico.',
    `Queremos renovar: ${lig.years} anos. Só falta a sua assinatura.`,
  ] : [
    `Alô, ${nome}? Aqui é a presidência do ${team.name}.`,
    'A gente sabe que a sua saída não foi do jeito que deveria. Foi um erro nosso.',
    'Você é um técnico histórico deste clube. A torcida pede o seu nome toda rodada.',
    `Queremos você de volta. O contrato já está pronto: ${lig.years} anos. Só falta a sua assinatura.`,
  ], [lig, nome, team.name, renovacao]);

  useEffect(() => {
    if (fase === 'assinado') return;
    const id = window.setInterval(() => setSeg(s => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [fase]);

  useEffect(() => {
    if (fase !== 'conversa' || visiveis > falas.length) return;
    const id = window.setTimeout(() => setVisiveis(v => v + 1), visiveis === 0 ? 600 : 1800);
    return () => window.clearTimeout(id);
  }, [fase, visiveis, falas.length]);

  useEffect(() => { fimFalas.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [visiveis]);

  const tempo = `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}`;

  const assinar = async () => {
    setErro('');
    setFase('assinando');
    const animacao = new Promise(r => window.setTimeout(r, 3000));
    setSalvando(true);
    try {
      if (renovacao) {
        await updateDoc(doc(db, 'teams', team.id), { contractStartYear: temporada, contractYears: lig.years });
        await animacao;
        setFase('assinado');
        setSalvando(false);
        return;
      }
      await updateDoc(doc(db, 'teams', team.id), {
        ownerId: userData.uid,
        ownerName: userData.name,
        ownerPhoto: userData.photoURL || null,
        interestedUsers: [],
        contractStartYear: temporada,
        contractYears: lig.years,
        [`demitidos.${userData.uid}`]: deleteField(),
      });
      // candidaturas abertas deixam de valer: ele já tem clube
      try { await salvarOpcoes('clubes', userData.uid, []); await salvarSobra('clubes', userData.uid, null); } catch { /* sem candidatura */ }
      await animacao;
      setFase('assinado');
    } catch (e) {
      console.error('Erro ao assinar o contrato:', e);
      setErro('Não deu para registrar o contrato agora. Tente de novo.');
      setFase('contrato');
    }
    setSalvando(false);
  };

  // o documento do usuário só é atualizado no fim: assim o modal não some no meio da festa
  const concluir = async () => {
    setSalvando(true);
    try {
      await updateDoc(doc(db, 'users', userData.uid), renovacao
        // a renovação substitui a proposta automática de renovação
        ? { ligacao: null, pendingRenewal: null }
        : { teamId: team.id, declaredInterestTeamId: null, ligacao: null });
    } catch (e) {
      console.error(e);
      setErro('Não deu para concluir agora. Tente de novo.');
      setSalvando(false);
    }
  };

  const recusar = async () => {
    setSalvando(true); setErro('');
    try {
      await updateDoc(doc(db, 'users', userData.uid), { ligacao: null });
    } catch (e) {
      console.error('Erro ao recusar:', e);
      setErro('Não deu para recusar agora. Tente de novo.');
      setSalvando(false);
    }
  };

  const assinou = fase === 'assinando' || fase === 'assinado';

  return (
    <div className="modal-overlay lig-overlay">
      {lig.hino && (
        // o hino entra depois do clique em Atender (o clique libera o som do vídeo)
        <iframe
          className="lig-hino"
          src={`https://www.youtube-nocookie.com/embed/${lig.hino}?autoplay=1&loop=1&playlist=${lig.hino}&controls=0&playsinline=1`}
          title="Hino"
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
      {fase === 'assinado' && <Confete cores={coresDoClube(lig.cor || team.color, lig.faixa)} />}

      {(fase === 'conversa' || fase === 'recusar') && (
        <div className="modal-content cx-modal lig-modal">
          <div className="lig-cel-wrap"><CelularEmLigacao logo={team.logoUrl} tempo={tempo} cor={lig.cor || team.color} faixa={lig.faixa ?? null} /></div>
          <h3 className="cx-h">Ligação do {team.name}</h3>
          <div className="lig-status">
            <img src={team.logoUrl} alt="" />
            <span>{lig.de || 'Presidência do clube'}</span>
            {lig.hino && <span className="lig-nota" title={lig.hinoNome || 'Hino'}>♪</span>}
          </div>

          {fase === 'conversa' ? (
            <>
              <div className="lig-falas">
                {falas.slice(0, visiveis).map((f, i) => <div key={i} className="lig-fala">{f}</div>)}
                {visiveis <= falas.length && <div className="lig-digitando"><i /><i /><i /></div>}
                <div ref={fimFalas} />
              </div>
              <div className="cx-actions">
                <button className="btn-secondary" onClick={() => setFase('recusar')}>Recusar</button>
                <button className="btn-primary cx-green" disabled={visiveis <= falas.length} onClick={() => setFase('contrato')}>
                  📄 Ver o contrato
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="cx-rule">⚠️ <span><b>Recusar de vez?</b> {renovacao
                ? 'A ligação não volta mais. Depois você decide pela proposta padrão de renovação.'
                : `A proposta do ${team.name} não volta mais.`}</span></div>
              {erro && <div className="cx-err">{erro}</div>}
              <div className="cx-actions">
                <button className="btn-secondary" disabled={salvando} onClick={() => { setFase('conversa'); setVisiveis(falas.length + 1); }}>Voltar à ligação</button>
                <button className="btn-danger" disabled={salvando} onClick={recusar}>{salvando ? 'Encerrando…' : 'Sim, recusar'}</button>
              </div>
            </>
          )}
        </div>
      )}

      {(fase === 'contrato' || assinou) && (
        <div className="modal-content cx-modal lig-modal lig-modal-contrato">
          <div className={`lig-papel ${assinou ? 'lig-papel-ok' : ''}`}>
            <div className="lig-papel-topo">
              <img src={team.logoUrl} alt="" />
              <div>
                <div className="lig-papel-clube">{clube}</div>
                <div className="lig-papel-tit">{renovacao ? 'Renovação de contrato de treinador' : 'Contrato de trabalho de treinador'}</div>
              </div>
            </div>
            <p>
              Pelo presente instrumento, o <b>{clube}</b>, doravante CONTRATANTE, e <b>{assinatura}</b>,
              doravante TREINADOR, ajustam o seguinte:
            </p>
            <ol>
              <li>{renovacao
                ? `O TREINADOR permanece no comando do futebol profissional do ${team.name}.`
                : `O TREINADOR volta a comandar o futebol profissional do ${team.name}.`}</li>
              <li>O contrato vale por <b>{lig.years} anos</b>, da temporada {temporada} até o fim da temporada {fim}.</li>
              <li>{lig.clausula || 'O CONTRATANTE reconhece o TREINADOR como técnico histórico do clube.'}</li>
            </ol>
            <div className="lig-assinaturas">
              <div className="lig-ass">
                <div className="lig-ass-linha"><span className="lig-ass-nome lig-ass-feita">Presidência</span></div>
                <small>{clube}</small>
              </div>
              <div className="lig-ass">
                <div className="lig-ass-linha">
                  {assinou && (
                    <>
                      <span className="lig-ass-nome lig-ass-escreve">{assinatura}</span>
                      {fase === 'assinando' && <span className="lig-caneta">✒️</span>}
                    </>
                  )}
                </div>
                <small>{assinatura}</small>
              </div>
            </div>
            {fase === 'assinado' && <div className="lig-carimbo">Assinado</div>}
          </div>

          {erro && <div className="cx-err">{erro}</div>}
          {fase === 'contrato' && (
            <div className="cx-actions">
              <button className="btn-secondary" onClick={() => setFase('recusar')}>Recusar</button>
              <button className="btn-primary cx-green" disabled={!podeAssinar} onClick={assinar}>✍️ Assinar como {assinatura}</button>
            </div>
          )}
          {fase === 'assinando' && <div className="cx-hint lig-centro">Assinando…</div>}
          {fase === 'assinado' && (
            <>
              <h3 className="cx-h lig-volta">{renovacao ? `${assinatura} renovou com o ${team.name}!` : `${assinatura} está de volta ao ${team.name}!`}</h3>
              <div className="cx-sub">{lig.years} anos de contrato, até {fim}.</div>
              <div className="cx-actions">
                <button className="btn-primary cx-green" disabled={salvando} onClick={concluir}>Bora, {team.name}!</button>
              </div>
            </>
          )}
        </div>
      )}
      {/* fechar sem decidir: o telefone continua tocando na mesinha */}
      {(fase === 'conversa' || fase === 'contrato') && (
        <button className="lig-depois" onClick={onFechar}>Atender depois</button>
      )}
    </div>
  );
};

/** Cores do clube para o papel picado: a cor principal e a das faixas (ou branco/preto para contrastar). */
function coresDoClube(cor?: string, faixa?: string | null): string[] {
  const c = cor || '#dc2626';
  const hex = c.replace('#', '');
  const n = parseInt(hex.length === 3 ? hex.split('').map(x => x + x).join('') : hex, 16);
  const escura = ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 90;
  const outra = faixa || (escura ? '#ffffff' : '#111111');
  return outra.toLowerCase() === c.toLowerCase() ? [c, escura ? '#ffffff' : '#111111'] : [c, outra];
}

const Confete: React.FC<{ cores: string[] }> = ({ cores }) => {
  const pecas = useMemo(() => Array.from({ length: 90 }, (_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 1.8,
    dur: 2.6 + Math.random() * 2.2,
    cor: cores[i % cores.length],
    rot: Math.random() * 360,
    w: 6 + Math.random() * 6,
  })), [cores.join()]);
  return (
    <div className="lig-confete" aria-hidden>
      {pecas.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, background: p.cor, width: p.w, height: p.w * 0.45, transform: `rotate(${p.rot}deg)` }} />
      ))}
    </div>
  );
};

export default LigacaoCGF;

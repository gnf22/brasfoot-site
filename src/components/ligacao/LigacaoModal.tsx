import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, updateDoc, deleteField } from 'firebase/firestore';
import { db } from '../../firebase';
import { UserData } from '../../services/userService';
import { salvarOpcoes, salvarSobra } from '../../services/escolhaService';
import './ligacao.css';

// Ligação especial de um clube para um técnico (users/{uid}.ligacao).
// Só aparece para quem tem o campo gravado no próprio documento.

interface Props {
  userData: UserData;
  team: { id: string; name: string; logoUrl: string; color?: string; secondaryColor?: string };
  temporada: number;
}

type Fase = 'tocando' | 'conversa' | 'recusar' | 'aceito' | 'recusado';

const primeiroNome = (n: string) => n.replace(/^(mr|sr|dr)\.?\s+/i, '').split(' ')[0];

const LigacaoModal: React.FC<Props> = ({ userData, team, temporada }) => {
  const lig = userData.ligacao!;
  const [fase, setFase] = useState<Fase>('tocando');
  const [visiveis, setVisiveis] = useState(0);
  const [seg, setSeg] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const audio = useRef<AudioContext | null>(null);
  const fimFalas = useRef<HTMLDivElement | null>(null);
  const nome = primeiroNome(userData.name);

  const falas = useMemo(() => lig.falas && lig.falas.length ? lig.falas : [
    `Alô, ${nome}? Aqui é a presidência do ${team.name}.`,
    'A gente sabe que a sua saída não foi do jeito que deveria. Foi um erro nosso.',
    `Você é um técnico histórico deste clube. A torcida pede o seu nome toda rodada.`,
    `Queremos você de volta. Preparamos uma proposta de ${lig.years} anos de contrato.`,
  ], [lig, nome, team.name]);

  // toque do telefone (só se o navegador deixar tocar som sem clique)
  useEffect(() => {
    if (fase !== 'tocando') return;
    let parar = false;
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx: AudioContext = new Ctx();
      audio.current = ctx;
      const toque = () => {
        if (parar || ctx.state !== 'running') return;
        const t0 = ctx.currentTime;
        for (let i = 0; i < 2; i++) {
          const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.value = 440; o2.frequency.value = 480;
          g.gain.setValueAtTime(0, t0 + i * 0.5);
          g.gain.linearRampToValueAtTime(0.06, t0 + i * 0.5 + 0.02);
          g.gain.setValueAtTime(0.06, t0 + i * 0.5 + 0.38);
          g.gain.linearRampToValueAtTime(0, t0 + i * 0.5 + 0.4);
          o.connect(g); o2.connect(g); g.connect(ctx.destination);
          o.start(t0 + i * 0.5); o2.start(t0 + i * 0.5);
          o.stop(t0 + i * 0.5 + 0.42); o2.stop(t0 + i * 0.5 + 0.42);
        }
      };
      // sem clique ainda o navegador deixa o som suspenso: o primeiro toque na página libera
      const liberar = () => { ctx.resume().then(toque).catch(() => {}); };
      document.addEventListener('pointerdown', liberar, { once: true });
      toque();
      const id = window.setInterval(toque, 3000);
      try { navigator.vibrate?.([400, 200, 400]); } catch { /* sem vibração */ }
      return () => { parar = true; window.clearInterval(id); document.removeEventListener('pointerdown', liberar); ctx.close().catch(() => {}); };
    } catch {
      return () => { parar = true; };
    }
  }, [fase]);

  // cronômetro da chamada e falas aparecendo uma a uma
  useEffect(() => {
    if (fase !== 'conversa' && fase !== 'recusar') return;
    const id = window.setInterval(() => setSeg((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [fase]);

  useEffect(() => {
    if (fase !== 'conversa' || visiveis > falas.length) return;
    const id = window.setTimeout(() => setVisiveis((v) => v + 1), visiveis === 0 ? 700 : 1900);
    return () => window.clearTimeout(id);
  }, [fase, visiveis, falas.length]);

  useEffect(() => { fimFalas.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [visiveis]);

  const tempo = `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}`;
  const propostaVisivel = visiveis > falas.length;

  const aceitar = async () => {
    setSalvando(true); setErro('');
    try {
      await updateDoc(doc(db, 'teams', team.id), {
        ownerId: userData.uid,
        ownerName: userData.name,
        ownerPhoto: userData.photoURL || null,
        interestedUsers: [],
        contractStartYear: temporada,
        contractYears: lig.years,
        [`demitidos.${userData.uid}`]: deleteField(),
      });
      await updateDoc(doc(db, 'users', userData.uid), {
        teamId: team.id,
        declaredInterestTeamId: null,
        ligacao: null,
      });
      // candidaturas abertas deixam de valer: ele já tem clube
      try { await salvarOpcoes('clubes', userData.uid, []); await salvarSobra('clubes', userData.uid, null); } catch { /* sem candidatura */ }
      setFase('aceito');
    } catch (e) {
      console.error('Erro ao aceitar a proposta:', e);
      setErro('Não deu para fechar o contrato agora. Tente de novo.');
    }
    setSalvando(false);
  };

  const recusar = async () => {
    setSalvando(true); setErro('');
    try {
      await updateDoc(doc(db, 'users', userData.uid), { ligacao: null });
      setFase('recusado');
    } catch (e) {
      console.error('Erro ao recusar:', e);
      setErro('Não deu para encerrar a ligação agora. Tente de novo.');
    }
    setSalvando(false);
  };

  const fechar = () => { /* o campo já foi limpo; o modal some com o snapshot */ setFase('recusado'); };

  const cor = team.color || '#c8102e';
  const estilo = { ['--lig-cor' as any]: cor } as React.CSSProperties;

  if (fase === 'recusado') return null;
  const comHino = !!lig.hino && fase !== 'tocando';

  return (
    <div className="lig-overlay" style={estilo}>
      {fase === 'aceito' && <Confete />}
      {comHino && (
        // o hino entra depois do clique em Atender (o clique libera o som do vídeo)
        <iframe
          className="lig-hino"
          src={`https://www.youtube-nocookie.com/embed/${lig.hino}?autoplay=1&loop=1&playlist=${lig.hino}&controls=0&playsinline=1`}
          title="Hino"
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
      <div className={`lig-phone lig-${fase}`}>
        <div className="lig-notch" />

        {fase === 'tocando' && (
          <div className="lig-tela lig-tela-tocando">
            <div className="lig-topo">
              <span className="lig-icone-tel lig-balanca">
                <IconeTelefone />
              </span>
              <span>Chamada recebida</span>
            </div>
            <div className="lig-escudo-wrap">
              <span className="lig-onda" />
              <span className="lig-onda lig-onda-2" />
              <span className="lig-onda lig-onda-3" />
              <img className="lig-escudo" src={team.logoUrl} alt={team.name} />
            </div>
            <div className="lig-quem">{team.name}</div>
            <div className="lig-sub">{lig.de || 'Presidência do clube'}</div>
            <div className="lig-chamando">chamando<span className="lig-pontos"><i>.</i><i>.</i><i>.</i></span></div>
            <div className="lig-botoes">
              <div className="lig-bt-col">
                <button className="lig-bt lig-bt-nao" onClick={() => setFase('recusar')} aria-label="Recusar">
                  <IconeTelefone desligar />
                </button>
                <span>Recusar</span>
              </div>
              <div className="lig-bt-col">
                <button className="lig-bt lig-bt-sim lig-pulsa" onClick={() => { audio.current?.close().catch(() => {}); setFase('conversa'); }} aria-label="Atender">
                  <IconeTelefone />
                </button>
                <span>Atender</span>
              </div>
            </div>
          </div>
        )}

        {(fase === 'conversa' || fase === 'recusar') && (
          <div className="lig-tela lig-tela-conversa">
            <div className="lig-cab">
              <img src={team.logoUrl} alt="" />
              <div>
                <strong>{team.name}</strong>
                <span>{fase === 'recusar' ? 'em espera' : `em ligação · ${tempo}`}</span>
              </div>
              {comHino && <span className="lig-nota" title={lig.hinoNome || 'Hino'}>♪</span>}
            </div>

            {fase === 'conversa' && (
              <div className="lig-falas">
                {falas.slice(0, visiveis).map((f, i) => (
                  <div key={i} className="lig-fala">{f}</div>
                ))}
                {visiveis <= falas.length && visiveis > 0 && <div className="lig-digitando"><i /><i /><i /></div>}

                {propostaVisivel && (
                  <div className="lig-proposta">
                    <div className="lig-proposta-tit">Proposta oficial</div>
                    <div className="lig-proposta-anos"><b>{lig.years}</b> anos de contrato</div>
                    <div className="lig-proposta-linha">Técnico do {team.name} a partir de {temporada}</div>
                    {erro && <div className="lig-erro">{erro}</div>}
                    <button className="lig-aceitar" disabled={salvando} onClick={aceitar}>
                      {salvando ? 'Assinando…' : `Aceitar e voltar ao ${team.name}`}
                    </button>
                    <button className="lig-link" disabled={salvando} onClick={() => setFase('recusar')}>Recusar a proposta</button>
                  </div>
                )}
                <div ref={fimFalas} />
              </div>
            )}

            {fase === 'recusar' && (
              <div className="lig-confirma">
                <p>Recusar de vez? A proposta do {team.name} não vai voltar.</p>
                {erro && <div className="lig-erro">{erro}</div>}
                <button className="lig-recusar" disabled={salvando} onClick={recusar}>{salvando ? 'Encerrando…' : 'Sim, recusar'}</button>
                <button className="lig-link" disabled={salvando} onClick={() => { setFase('conversa'); setVisiveis(falas.length + 1); }}>Voltar para a ligação</button>
              </div>
            )}
          </div>
        )}

        {fase === 'aceito' && (
          <div className="lig-tela lig-tela-aceito">
            <img className="lig-escudo lig-escudo-grande" src={team.logoUrl} alt={team.name} />
            <div className="lig-volta">Ele voltou!</div>
            <p>{userData.name} é de novo o técnico do <b>{team.name}</b>.</p>
            {comHino && <div className="lig-musica">♪ {lig.hinoNome || 'Hino do clube'}</div>}
            <p className="lig-dim">{lig.years} anos de contrato a partir de {temporada}.</p>
            <button className="lig-aceitar" onClick={fechar}>Bora!</button>
          </div>
        )}
      </div>
    </div>
  );
};

const IconeTelefone: React.FC<{ desligar?: boolean }> = ({ desligar }) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" style={desligar ? { transform: 'rotate(135deg)' } : undefined} aria-hidden>
    <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
  </svg>
);

const Confete: React.FC = () => {
  const pecas = useMemo(() => Array.from({ length: 90 }, (_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 1.8,
    dur: 2.6 + Math.random() * 2.2,
    cor: i % 3 === 0 ? '#111' : i % 3 === 1 ? 'var(--lig-cor)' : '#fff',
    rot: Math.random() * 360,
    w: 6 + Math.random() * 6,
  })), []);
  return (
    <div className="lig-confete" aria-hidden>
      {pecas.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, background: p.cor, width: p.w, height: p.w * 0.45, transform: `rotate(${p.rot}deg)` }} />
      ))}
    </div>
  );
};

export default LigacaoModal;

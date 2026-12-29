import React, { useEffect, useMemo, useRef, useState } from 'react';
import { draw, H, W, RUN_S, FLY_S } from './pixelScene';
import { Disputa } from '../../services/escolhaService';
import { COBRANCA_S, INTRO_S } from '../../services/penaltyEngine';
import './escolha.css';

interface Props {
  disputa: Disputa;
  inicio: number;          // instante (ms) em que a disputa começa; ao vivo = disputa.inicio
  aoVivo: boolean;
  onClose: () => void;
}

// quantas cobranças já têm resultado visível no instante "elapsed" (s)
function feitas(elapsed: number, total: number) {
  if (elapsed < INTRO_S) return 0;
  const k = elapsed - INTRO_S;
  const i = Math.floor(k / COBRANCA_S);
  const t = k - i * COBRANCA_S;
  return Math.min(total, i + (t > RUN_S + FLY_S + 0.1 ? 1 : 0));
}

const PenaltyShootout: React.FC<Props> = ({ disputa, inicio, aoVivo, onClose }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [agora, setAgora] = useState(Date.now());
  const n = disputa.cobrancas.length;
  const porUid = useMemo(() => Object.fromEntries(disputa.participantes.map(p => [p.uid, p])), [disputa]);

  useEffect(() => {
    let raf = 0;
    let ultimo = 0;
    const loop = () => {
      const now = Date.now();
      const elapsed = (now - inicio) / 1000;
      const ctx = canvas.current?.getContext('2d');
      if (ctx) {
        let i = Math.floor((elapsed - INTRO_S) / COBRANCA_S);
        let t = elapsed - INTRO_S - i * COBRANCA_S;
        if (elapsed < INTRO_S) { i = 0; t = 0; }
        if (i >= n) { i = n - 1; t = COBRANCA_S - 0.4; }
        const c = disputa.cobrancas[i];
        const p = porUid[c.uid];
        draw(ctx, Math.max(0, t), { outcome: c.resultado, shot: c.chute, keeper: c.goleiro, shirt: p.cor, shirt2: p.cor2, num: p.num });
      }
      if (now - ultimo > 150) { ultimo = now; setAgora(now); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [disputa, inicio, n, porUid]);

  const elapsed = (agora - inicio) / 1000;
  const prontas = feitas(elapsed, n);
  const acabou = elapsed >= INTRO_S + n * COBRANCA_S;
  const atual = !acabou && elapsed >= INTRO_S ? disputa.cobrancas[Math.min(n - 1, Math.floor((elapsed - INTRO_S) / COBRANCA_S))] : null;
  const ultimaDe = (uid: string) => disputa.cobrancas.map(c => c.uid).lastIndexOf(uid);

  const vencedor = porUid[disputa.vencedor];
  const perdedores = disputa.participantes.filter(p => p.uid !== disputa.vencedor).map(p => p.nome);
  const teveMorte = disputa.cobrancas.some(c => c.morteSubita);

  const rotulo = () => {
    if (!atual) return elapsed < INTRO_S ? 'Os técnicos vão para a marca do pênalti…' : '';
    const idx = disputa.cobrancas.indexOf(atual);
    if (atual.morteSubita) return 'Morte súbita';
    const antes = disputa.cobrancas.slice(0, idx).filter(c => c.uid === atual.uid).length;
    return `${antes + 1}ª cobrança`;
  };

  return (
    <div className="pk-overlay">
      <div className="pk-box">
        <div className="pk-hd" style={{ background: `linear-gradient(90deg, ${disputa.teamCor}55, transparent 55%)` }}>
          <img src={disputa.teamLogo} alt="" />
          <div>
            <div className="pk-k">DISPUTA DE PÊNALTIS</div>
            <div className="pk-t">{disputa.teamNome}</div>
          </div>
          <div className="pk-chips">
            <span className="pk-chip">{disputa.rodada === 4 ? 'Sobras' : `Rodada ${disputa.rodada} · ${disputa.rodada}ª opção`}</span>
            <span className="pk-chip">{disputa.participantes.length} técnicos</span>
          </div>
          <div className="pk-live">{aoVivo && !acabou ? <><i />AO VIVO</> : acabou ? 'Encerrada' : 'Replay'}</div>
          <button className="pk-x" onClick={onClose} title="Fechar">✕</button>
        </div>
        <div className="pk-body">
          <div className="pk-stage">
            <canvas ref={canvas} width={W} height={H} />
            <div className="pk-now">
              {atual && <><span>{rotulo()} ·</span> <b>{porUid[atual.uid].nome}</b></>}
              {!atual && !acabou && <span>{rotulo()}</span>}
              {atual && <span className="pk-n">cobrança {disputa.cobrancas.indexOf(atual) + 1}</span>}
            </div>
            {acabou && vencedor && (
              <div className="pk-win">
                <div className="pk-card">
                  <img src={disputa.teamLogo} alt="" />
                  <div className="a">NOVO TÉCNICO · {disputa.teamNome.toUpperCase()}</div>
                  <div className="b">{vencedor.nome}</div>
                  <div className="c">{teveMorte ? 'Venceu na morte súbita' : 'Venceu nos pênaltis'} · {disputa.placar}</div>
                  {perdedores.length > 0 && disputa.rodada < 4 && (
                    <div className="d">{perdedores.join(' e ')} {perdedores.length > 1 ? 'seguem' : 'segue'} para a próxima opção</div>
                  )}
                  <button className="pk-btn" onClick={onClose}>Fechar</button>
                </div>
              </div>
            )}
          </div>
          <div className="pk-side">
            <h3>PLACAR</h3>
            <div>
              {disputa.participantes.map(p => {
                const minhas = disputa.cobrancas.map((c, i) => ({ c, i })).filter(x => x.c.uid === p.uid);
                const visiveis = minhas.filter(x => x.i < prontas);
                const gols = visiveis.filter(x => x.c.resultado === 'gol').length;
                const fora = p.uid !== disputa.vencedor && prontas > ultimaDe(p.uid);
                // 5 casas; as alternadas aparecem uma a uma, quando a cobrança começa (o total já sorteado não aparece antes)
                const iniciadas = atual ? disputa.cobrancas.indexOf(atual) + 1 : prontas;
                const slots = Math.max(5, minhas.filter(x => x.i < iniciadas).length);
                return (
                  <div key={p.uid} className={`pk-row ${atual?.uid === p.uid ? 'cur' : ''} ${fora ? 'out' : ''}`}>
                    <div className="pk-av" style={{ background: p.cor }}>
                      {p.foto ? <img src={p.foto} alt="" referrerPolicy="no-referrer" /> : p.nome.split(' ').map(s => s[0]).slice(0, 2).join('')}
                    </div>
                    <div className="pk-nm">{p.nome}<small>camisa {p.num}{fora ? ' · eliminado' : ''}</small></div>
                    <div className="pk-kicks">
                      {Array.from({ length: slots }).map((_, k) => {
                        const x = visiveis[k];
                        const cls = x ? (x.c.resultado === 'gol' ? 'g' : 'x') : '';
                        return <span key={k} className={`${cls} ${k >= 5 ? 'sd' : ''}`} />;
                      })}
                    </div>
                    <div className="pk-tot">{gols}</div>
                  </div>
                );
              })}
            </div>
            <div className="pk-rule">
              <b>Todos batem 5.</b> Quem fizer mais gols fica com a vaga de técnico; quem não pode mais alcançar o líder sai antes.
              Empate no topo: cobranças alternadas só entre os empatados, até alguém errar.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PenaltyShootout;

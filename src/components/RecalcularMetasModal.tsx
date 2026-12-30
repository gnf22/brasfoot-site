import React, { useMemo, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { BalancoTemporada, formatGoalName, formatGoalSerieA } from '../services/seasonService';
import { calcularMetasJustas, historicoDoClube, Metas } from '../services/metasJustas';

interface TeamMetas {
  id: string;
  name: string;
  logoUrl: string;
  ownerName: string | null;
  division?: 'A' | 'B' | 'NONE';
  clubStatus?: string;
  isActive?: boolean;
  goals?: Partial<Metas>;
}

interface Props {
  teams: TeamMetas[];
  balancos: BalancoTemporada[];
  onClose: () => void;
  onDone: (alterados: number) => void;
}

const COMPS: { key: keyof Metas; label: string }[] = [
  { key: 'serieA', label: 'Série A' },
  { key: 'serieB', label: 'Série B' },
  { key: 'copaBrasil', label: 'Copa do Brasil' },
  { key: 'internacional', label: 'Internacional' }
];

const fmt = (k: keyof Metas, v?: string) => (k === 'serieA' ? formatGoalSerieA(v) : formatGoalName(v));

/** Recalcula as metas de todos os clubes pelo porte + últimas temporadas e grava só as que mudaram. */
const RecalcularMetasModal: React.FC<Props> = ({ teams, balancos, onClose, onDone }) => {
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState('');

  const linhas = useMemo(() => teams
    .filter((t) => t.isActive !== false && (t.division === 'A' || t.division === 'B'))
    .map((t) => {
      const historico = historicoDoClube(t.id, balancos as any);
      const novas = calcularMetasJustas(t as any, historico);
      const mudou = COMPS.some(({ key }) => fmt(key, t.goals?.[key]) !== fmt(key, novas[key]));
      return { t, novas, temporadas: historico.length, mudou };
    })
    .sort((a, b) => (a.t.division || '').localeCompare(b.t.division || '') || a.t.name.localeCompare(b.t.name)),
  [teams, balancos]);

  const alterar = linhas.filter((l) => l.mudou);

  const aplicar = async () => {
    setGravando(true);
    setErro('');
    try {
      for (const l of alterar) await updateDoc(doc(db, 'teams', l.t.id), { goals: l.novas });
      onDone(alterar.length);
      onClose();
    } catch (e: any) {
      setErro(e?.message || String(e));
      setGravando(false);
    }
  };

  const cel: React.CSSProperties = { padding: '6px 8px', borderBottom: '1px solid var(--border-color)', fontSize: '0.82rem', verticalAlign: 'top' };

  return (
    <div className="modal-overlay" onClick={() => !gravando && onClose()}>
      <div className="modal-content" style={{ maxWidth: 980, width: '95vw', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>⚖️ Recalcular metas dos clubes</h2>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          A mesma regra para todos: a meta parte do <strong>porte do clube</strong> e se ajusta ao que ele fez nas
          <strong> últimas 3 temporadas</strong> (a mais recente pesa mais). No campeonato o desempenho pesa 2/3; nas copas, metade.
          Cada porte tem um teto (Grande até Top 2, Médio até Top 4, Pequeno até Top 6), para ninguém ganhar meta de título.
        </p>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left' }}>
              <th style={cel}>Clube</th>
              {COMPS.map((c) => <th key={c.key} style={cel}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ t, novas, temporadas, mudou }) => (
              <tr key={t.id} style={{ opacity: mudou ? 1 : 0.55 }}>
                <td style={cel}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <img src={t.logoUrl} alt="" style={{ width: 20, height: 20, objectFit: 'contain' }} />
                    <div>
                      <strong>{t.name}</strong>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        Série {t.division} · {t.clubStatus || 'Grande'} · {temporadas ? `${temporadas} temporada${temporadas > 1 ? 's' : ''}` : 'sem histórico'}
                      </div>
                    </div>
                  </div>
                </td>
                {COMPS.map(({ key }) => {
                  const antes = fmt(key, t.goals?.[key]);
                  const depois = fmt(key, novas[key]);
                  return (
                    <td key={key} style={cel}>
                      {antes === depois
                        ? <span>{depois}</span>
                        : <span><s style={{ color: 'var(--text-secondary)' }}>{antes}</s><br /><strong style={{ color: 'var(--primary-color)' }}>{depois}</strong></span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {erro && <p style={{ color: 'var(--danger-color)' }}>Erro ao gravar: {erro}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button className="btn-secondary" onClick={onClose} disabled={gravando}>Cancelar</button>
          <button className="btn-primary" onClick={aplicar} disabled={gravando || alterar.length === 0}>
            {gravando ? 'Gravando…' : alterar.length ? `Aplicar novas metas (${alterar.length} clubes)` : 'Nada a mudar'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default RecalcularMetasModal;

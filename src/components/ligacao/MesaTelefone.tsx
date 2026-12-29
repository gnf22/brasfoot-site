import React from 'react';

/** A mesinha da CGF com um celular vibrando em cima (ou vazia: o celular já está na mão). */
const MesaTelefone: React.FC<{ fora?: boolean; logo?: string; cor?: string; className?: string }> = ({ fora, logo, cor = '#dc2626', className }) => (
  <svg viewBox="0 0 195 205" className={`cx-desk ${className || ''}`} aria-hidden="true">
    <ellipse cx="98" cy="196" rx="86" ry="9" fill="#000" opacity=".08" />
    <rect x="72" y="46" width="6" height="96" fill="#5b3a22" />
    <rect x="23" y="76" width="7" height="104" rx="1.5" fill="#6f4a2f" />
    <rect x="164" y="101" width="7" height="88" rx="1.5" fill="#5b3a22" />
    <polygon points="30,150 115,199 115,193 30,144" fill="#5b3a22" />
    <rect x="115" y="131" width="8" height="64" rx="1.5" fill="#7c5434" />
    <polygon points="23,70 118.3,125 118.3,141 23,86" fill="#8b5e3c" />
    <polygon points="118.3,125 170.3,95 170.3,111 118.3,141" fill="#6f4a2f" />
    <polygon points="45,90 96,119.5 96,128.5 45,99" fill="#7c5434" />
    <ellipse cx="70.5" cy="110" rx="3" ry="2" fill="#fbbf24" />
    <polygon points="75,40 170.3,95 118.3,125 23,70" fill="#b07a4f" />
    <polygon points="75,40 170.3,95 168,96.3 75,42.6 25.3,71.3 23,70" fill="#c48d5d" />
    <ellipse cx="146" cy="99" rx="8" ry="4" fill="#000" opacity=".12" />
    <path d="M139 87 v8 a7 3.5 0 0 0 14 0 v-8z" fill="#1e293b" />
    <ellipse cx="146" cy="87" rx="7" ry="3.5" fill="#334155" />
    <ellipse cx="146" cy="87" rx="4" ry="2" fill="#0f172a" />
    <path d="M146 88 L163 40" stroke="#64748b" strokeWidth="1.4" />
    <path d="M163 40 C 170 50, 160 66, 151 76 C 152 64, 156 50, 163 40z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />

    {!fora && (
      <g className="lig-tel lig-tel-toca">
        <ellipse cx="95" cy="88" rx="24" ry="7" fill="#000" opacity=".14" />
        <polygon points="70.7,76 101.9,94 101.9,97 70.7,79" fill="#374151" />
        <polygon points="101.9,94 119.3,84 119.3,87 101.9,97" fill="#1f2937" />
        <polygon points="88.1,66 119.3,84 101.9,94 70.7,76" fill="#111827" />
        <polygon points="89.1,68.1 115.7,83.4 100.9,91.9 74.3,76.6" fill={cor} />
        <polygon className="lig-tela-cel" points="89.1,68.1 115.7,83.4 100.9,91.9 74.3,76.6" fill="#fff" />
        {logo && (
          <g transform="matrix(0.866,0.5,-0.866,0.5,95,80)">
            <circle r="9" fill="#fff" />
            <image href={logo} x="-7" y="-7" width="14" height="14" />
          </g>
        )}
        <g className="lig-ondas" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round">
          <path className="o1" d="M64 62 q -7 8 -2 17" />
          <path className="o2" d="M57 57 q -10 13 -3 27" />
          <path className="o1" d="M126 76 q 7 8 2 17" />
          <path className="o2" d="M133 71 q 10 13 3 27" />
        </g>
      </g>
    )}
  </svg>
);

export default MesaTelefone;

/** O celular na mão, em ligação: escudo do clube na tela, tempo e ondas de som. */
export const CelularEmLigacao: React.FC<{ logo: string; tempo: string; cor?: string; faixa?: string | null }> = ({ logo, tempo, cor = '#dc2626', faixa = null }) => (
  <svg viewBox="0 0 150 170" className="lig-cel" aria-hidden="true">
    <ellipse cx="75" cy="162" rx="34" ry="5" fill="#000" opacity=".08" />
    <g className="lig-cel-ondas" fill="none" stroke="#22c55e" strokeWidth="3" strokeLinecap="round">
      <path className="o1" d="M30 62 q -9 20 0 40" />
      <path className="o2" d="M18 54 q -14 28 0 56" />
      <path className="o1" d="M120 62 q 9 20 0 40" />
      <path className="o2" d="M132 54 q 14 28 0 56" />
    </g>
    <rect x="42" y="8" width="66" height="148" rx="14" fill="#111827" />
    <rect x="46" y="14" width="58" height="136" rx="10" fill="#f8fafc" />
    <rect x="46" y="14" width="58" height="62" rx="10" fill={cor} />
    <rect x="46" y="60" width="58" height="16" fill={cor} />
    {faixa && (
      <>
        <rect x="46" y="44" width="58" height="5" fill={faixa} opacity=".85" />
        <rect x="46" y="54" width="58" height="5" fill={faixa} opacity=".85" />
        <rect x="46" y="64" width="58" height="5" fill={faixa} opacity=".85" />
      </>
    )}
    <rect x="64" y="17" width="22" height="5" rx="2.5" fill="#111827" opacity=".6" />
    <circle cx="75" cy="44" r="17" fill="#fff" />
    <image href={logo} x="62" y="31" width="26" height="26" />
    <text x="75" y="92" textAnchor="middle" fontSize="9" fontWeight="800" fill="#111827">em ligação</text>
    <text x="75" y="105" textAnchor="middle" fontSize="10" fontWeight="700" fill="#16a34a" style={{ fontVariantNumeric: 'tabular-nums' }}>{tempo}</text>
    <circle cx="75" cy="130" r="10" fill="#ef4444" />
    <path d="M69.5 131.2 q 5.5 -4.2 11 0 l -1.6 2.2 q -1 -0.2 -1.8 -1.4 v -1.2 q -2.1 -0.8 -4.2 0 v 1.2 q -0.8 1.2 -1.8 1.4z" fill="#fff" />
  </svg>
);

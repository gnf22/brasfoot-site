import React from 'react';

/** Mesinha em perspectiva com uma carta, nada, ou um presente em cima. */
const Mesa: React.FC<{ modo: 'carta' | 'vazia' | 'presente'; className?: string }> = ({ modo, className }) => (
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
    {modo === 'carta' && (
      <g className="cx-env">
        <polygon points="83.7,59 127,84 101,99 57.7,74" fill="#fff" stroke="#94a3b8" strokeWidth="1" />
        <polygon points="83.7,59 57.7,74 92.3,79" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1" strokeLinejoin="round" />
        <ellipse className="cx-seal" cx="92.3" cy="79" rx="4.6" ry="3" fill="#ef4444" />
        <ellipse cx="92.3" cy="78.4" rx="2.2" ry="1.3" fill="#fca5a5" />
      </g>
    )}
    {modo === 'presente' && (
      <g className="cx-box">
        <polygon points="66.3,52 96.7,69.5 96.7,97.5 66.3,80" fill="#10b981" />
        <polygon points="96.7,69.5 122.6,54.5 122.6,82.5 96.7,97.5" fill="#059669" />
        <polygon points="92.3,37 122.6,54.5 96.7,69.5 66.3,52" fill="#34d399" />
        <line x1="81.5" y1="60.7" x2="81.5" y2="88.7" stroke="#fde68a" strokeWidth="5" />
        <line x1="109.6" y1="62" x2="109.6" y2="90" stroke="#fcd34d" strokeWidth="5" />
        <line x1="107.5" y1="45.7" x2="81.5" y2="60.7" stroke="#fde68a" strokeWidth="5" />
        <line x1="79.3" y1="44.5" x2="109.6" y2="62" stroke="#fde68a" strokeWidth="5" />
        <ellipse cx="88" cy="47" rx="8" ry="5" fill="#fbbf24" transform="rotate(-25 88 47)" />
        <ellipse cx="101" cy="47" rx="8" ry="5" fill="#f59e0b" transform="rotate(25 101 47)" />
        <circle cx="94.5" cy="51" r="3.2" fill="#d97706" />
      </g>
    )}
  </svg>
);

export default Mesa;

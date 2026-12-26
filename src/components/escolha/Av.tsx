import React from 'react';

const CORES = ['#c4302b', '#1b4fa8', '#1f8a4c', '#7c3aed', '#0f766e', '#b45309', '#be123c', '#334155', '#0369a1', '#4d7c0f'];

export const iniciais = (nome: string) =>
  nome.split(' ').filter(Boolean).map(s => s[0]).slice(0, 2).join('').toUpperCase();

export const corDe = (id: string) => CORES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % CORES.length];

const Av: React.FC<{ id: string; nome: string; foto?: string | null; size?: number }> = ({ id, nome, foto, size = 22 }) => (
  <span className="esc-av" style={{ width: size, height: size, background: corDe(id) }}>
    {foto ? <img src={foto} alt="" referrerPolicy="no-referrer" /> : iniciais(nome)}
  </span>
);

export default Av;

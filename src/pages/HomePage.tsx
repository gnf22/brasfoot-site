import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { EMULADOR } from '../firebase';
import { CONTAS_TESTE } from '../testeContas';

const HomePage: React.FC = () => {
  const { user, loading, loginWithGoogle, loginTeste } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      navigate('/teams');
    }
  }, [user, loading, navigate]);

  if (loading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div className="home-container">
      <div className="glass-card login-card">
        <h1>Brasfoot FutNews</h1>
        <p>Gerencie o seu time e acompanhe a liga.</p>
        <button className="btn-social" onClick={loginWithGoogle}>
          <img src="https://img.icons8.com/color/24/000000/google-logo.png" alt="Google logo" />
          Entrar com Google
        </button>
        {EMULADOR && (
          <div style={{ marginTop: '1.25rem', borderTop: '1px dashed var(--border-color)', paddingTop: '1rem', textAlign: 'left' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#b45309', marginBottom: '0.5rem' }}>MODO TESTE · Firebase local</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              {CONTAS_TESTE.map(c => (
                <button key={c.email} className="btn-secondary" style={{ fontSize: '0.8rem', padding: '6px 8px' }} onClick={() => loginTeste(c.email)}>
                  {c.nome}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default HomePage;

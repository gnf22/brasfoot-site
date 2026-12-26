// Preenche o Firebase LOCAL de teste (emuladores) com clubes e técnicos falsos.
// Uso: npm run teste:dados            (já com candidaturas de exemplo)
//      npm run teste:dados -- --vazio (sem candidaturas)
// Nunca toca no Firebase real: só fala com 127.0.0.1.

const PROJETO = 'demo-futnews';
const FS = `http://127.0.0.1:8080/v1/projects/${PROJETO}/databases/(default)/documents`;
const AUTH = 'http://127.0.0.1:9099';
const SENHA = 'teste123'; // igual a src/testeContas.ts
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const VAZIO = process.argv.includes('--vazio');

const W = 'https://upload.wikimedia.org/wikipedia/';
const CLUBES = [
  ['flamengo', 'Flamengo', 'Grande', '#c52613', '#000000', W + 'commons/thumb/9/96/Clube_de_Regatas_do_Flamengo_logo.svg/330px-Clube_de_Regatas_do_Flamengo_logo.svg.png'],
  ['palmeiras', 'Palmeiras', 'Grande', '#056938', '#ffffff', W + 'commons/thumb/6/60/SE_Palmeiras_2025_crest.png/330px-SE_Palmeiras_2025_crest.png'],
  ['santos', 'Santos', 'Grande', '#000000', '#ffffff', W + 'commons/thumb/0/0e/Santos_Futebol_Clube_logo_%28with_stars_and_crown%29.png/330px-Santos_Futebol_Clube_logo_%28with_stars_and_crown%29.png'],
  ['corinthians', 'Corinthians', 'Grande', '#000000', '#ffffff', W + 'pt/thumb/b/b4/Corinthians_simbolo.png/330px-Corinthians_simbolo.png'],
  ['sao-paulo', 'São Paulo', 'Grande', '#cb0017', '#000000', W + 'commons/thumb/f/f4/S%C3%A3o_Paulo_Futebol_Clube_logo_%282022%29.svg/330px-S%C3%A3o_Paulo_Futebol_Clube_logo_%282022%29.svg.png'],
  ['cruzeiro', 'Cruzeiro', 'Médio', '#2f529e', '#ffffff', W + 'commons/thumb/9/90/Cruzeiro_Esporte_Clube_%28logo%29.svg/960px-Cruzeiro_Esporte_Clube_%28logo%29.svg.png'],
  ['gremio', 'Grêmio', 'Médio', '#1283c0', '#000000', W + 'commons/thumb/0/08/Gremio_logo.svg/330px-Gremio_logo.svg.png'],
  ['internacional', 'Internacional', 'Médio', '#dc2626', '#ffffff', W + 'commons/thumb/c/c5/Sport_Club_Internacional_logo.svg/960px-Sport_Club_Internacional_logo.svg.png'],
  ['sport', 'Sport', 'Pequeno', '#d61f27', '#000000', W + 'pt/thumb/1/1a/Sport-clube-recife.svg/330px-Sport-clube-recife.svg.png'],
  ['vitoria', 'Vitória', 'Pequeno', '#ff1504', '#000000', W + 'commons/thumb/1/15/Esporte_Clube_Vit%C3%B3ria_%282024%29.svg/960px-Esporte_Clube_Vit%C3%B3ria_%282024%29.svg.png'],
];

// seleções da Euro & Copa América: [id, nome, confederação, cor, cor2, código da bandeira, grupo]
const SELECOES = [
  ['franca', 'França', 'UEFA', '#1e3a8a', '#ffffff', 'fr', 'EURO_A'],
  ['alemanha', 'Alemanha', 'UEFA', '#111111', '#dd0000', 'de', 'EURO_A'],
  ['espanha', 'Espanha', 'UEFA', '#c60b1e', '#ffc400', 'es', 'EURO_A'],
  ['inglaterra', 'Inglaterra', 'UEFA', '#ffffff', '#ce1124', 'gb-eng', 'EURO_A'],
  ['italia', 'Itália', 'UEFA', '#0b5fa5', '#ffffff', 'it', 'EURO_B'],
  ['portugal', 'Portugal', 'UEFA', '#c8102e', '#046a38', 'pt', 'EURO_B'],
  ['holanda', 'Holanda', 'UEFA', '#f36c21', '#21468b', 'nl', 'EURO_B'],
  ['belgica', 'Bélgica', 'UEFA', '#c8102e', '#111111', 'be', 'EURO_B'],
  ['brasil', 'Brasil', 'CONMEBOL', '#f7d117', '#009c3b', 'br', 'CA_A'],
  ['argentina', 'Argentina', 'CONMEBOL', '#74acdf', '#ffffff', 'ar', 'CA_A'],
  ['uruguai', 'Uruguai', 'CONMEBOL', '#5aa9e6', '#ffffff', 'uy', 'CA_B'],
  ['colombia', 'Colômbia', 'CONMEBOL', '#fcd116', '#003893', 'co', 'CA_B'],
];
// quem já comanda uma seleção
const DONOS_SELECAO = { 'admin@teste.local': 'inglaterra', 'golf@teste.local': 'franca' };
// candidaturas de exemplo: Brasil disputado por 3; França já tem dono (a 2ª opção do Alfa é pulada)
const OPCOES_SELECAO = {
  'alfa@teste.local': ['brasil', 'franca', 'argentina'],
  'bravo@teste.local': ['brasil', 'espanha'],
  'charlie@teste.local': ['argentina', 'brasil'],
  'delta@teste.local': ['espanha', 'italia', 'portugal'],
  'eco@teste.local': ['portugal'],
  'fox@teste.local': ['brasil', 'alemanha'],
};

// [email, nome, clube atual]
const CONTAS = [
  ['admin@teste.local', 'Admin Teste', 'vitoria'],
  ['alfa@teste.local', 'Técnico Alfa', null],
  ['bravo@teste.local', 'Técnico Bravo', null],
  ['charlie@teste.local', 'Técnico Charlie', null],
  ['delta@teste.local', 'Técnico Delta', null],
  ['eco@teste.local', 'Técnico Eco', null],
  ['fox@teste.local', 'Técnico Fox', null],
  ['golf@teste.local', 'Técnico Golf', 'corinthians'],
  ['hotel@teste.local', 'Técnico Hotel', 'sao-paulo'],
];

// candidaturas de exemplo: Flamengo e Palmeiras disputados, Santos com candidato único
const OPCOES = {
  'alfa@teste.local': ['flamengo', 'palmeiras', 'santos'],
  'bravo@teste.local': ['flamengo', 'gremio'],
  'charlie@teste.local': ['flamengo', 'internacional', 'cruzeiro'],
  'delta@teste.local': ['palmeiras', 'flamengo'],
  'eco@teste.local': ['santos', 'palmeiras', 'gremio'],
  'fox@teste.local': ['palmeiras', 'cruzeiro'],
};

function valor(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(valor) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valor(x)])) } };
}

async function gravar(caminho, dados) {
  const r = await fetch(`${FS}/${caminho}`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: valor(dados).mapValue.fields }) });
  if (!r.ok) throw new Error(`${caminho}: ${r.status} ${await r.text()}`);
}

async function main() {
  try {
    await fetch(`${AUTH}/emulator/v1/projects/${PROJETO}/accounts`, { method: 'DELETE' });
  } catch {
    console.error('Os emuladores não estão rodando. Abra outro terminal e rode: npm run teste:emuladores');
    process.exit(1);
  }
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJETO}/databases/(default)/documents`, { method: 'DELETE' });

  const uids = {};
  for (const [email, nome] of CONTAS) {
    const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: SENHA, displayName: nome, returnSecureToken: true }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(`conta ${email}: ${JSON.stringify(j)}`);
    uids[email] = j.localId;
  }

  const donos = Object.fromEntries(CONTAS.filter(c => c[2]).map(([email, nome, clube]) => [clube, { uid: uids[email], nome }]));
  for (const [id, name, clubStatus, color, secondaryColor, logoUrl] of CLUBES) {
    const dono = donos[id];
    await gravar(`teams/${id}`, {
      name, logoUrl, color, secondaryColor, clubStatus, division: 'A', isActive: true,
      ownerId: dono?.uid ?? null, ownerName: dono?.nome ?? null, ownerPhoto: null,
      interestedUsers: [], contractYears: 2, defaultContractYears: 2, contractStartYear: dono ? 2026 : null,
    });
  }

  const donosSel = Object.fromEntries(Object.entries(DONOS_SELECAO).map(([email, sel]) => [sel, { uid: uids[email], nome: CONTAS.find(c => c[0] === email)[1] }]));
  const grupos = {};
  for (const [id, name, confederation, color, secondaryColor, bandeira, grupo] of SELECOES) {
    const dono = donosSel[id];
    await gravar(`national_teams/${id}`, {
      name, confederation, color, secondaryColor, logoUrl: `https://flagcdn.com/w160/${bandeira}.png`, isActive: true,
      ownerId: dono?.uid ?? null, ownerName: dono?.nome ?? null, ownerPhoto: null, interestedUsers: [],
    });
    (grupos[grupo] ||= []).push(id);
  }
  await gravar('tournaments/euro_copa', grupos);

  for (const [email, nome, clube] of CONTAS) {
    const uid = uids[email];
    await gravar(`users/${uid}`, { uid, name: nome, email, photoURL: '', teamId: clube, nationalTeamId: DONOS_SELECAO[email] ?? null, prestige: 100 });
    if (!VAZIO && OPCOES[email]) await gravar(`candidaturas/${uid}`, { uid, opcoes: OPCOES[email] });
    if (!VAZIO && OPCOES_SELECAO[email]) await gravar(`candidaturas_euro_copa/${uid}`, { uid, opcoes: OPCOES_SELECAO[email] });
  }

  if (!VAZIO) {
    const contar = (o) => { const c = {}; Object.values(o).flat().forEach(t => { c[t] = (c[t] || 0) + 1; }); return c; };
    await gravar('settings/contagem_clubes', { times: contar(OPCOES) });
    await gravar('settings/contagem_euro_copa', { times: contar(OPCOES_SELECAO) });
  }

  await gravar('settings/season', { currentYear: 2027, status: 'ongoing' });
  await gravar('settings/global', {
    transferWindowOpen_clubes: true, transferWindowOpen_world_cup: false, transferWindowOpen_euro_copa: true, activeView: 'clubes',
  });

  console.log(`Pronto: ${CLUBES.length} clubes, ${SELECOES.length} seleções e ${CONTAS.length} contas de teste${VAZIO ? '' : ', com candidaturas de exemplo'}.`);
  console.log('Abra http://localhost:3001/brasfoot-site/ e escolha um técnico em "Modo teste".');
}

main().catch(e => { console.error(e); process.exit(1); });

// Backup do Firestore em JSON e cópia para outro projeto (com os tipos preservados).
//
//   node scripts/migrar-projeto.mjs backup  <projeto>            -> backups/<projeto>-<data>.json
//   node scripts/migrar-projeto.mjs copiar  <arquivo.json> <projeto-destino> [--so-faltando]
//     --so-faltando: grava só os documentos que ainda não existem no destino (não sobrescreve nada)
//
// O token de acesso vem da variável FS_TOKEN (conta dona dos projetos, via firebase login).
// Com um token de dono as regras do Firestore não se aplicam: lê as candidaturas também.
import fs from 'node:fs';
import path from 'node:path';

const TOKEN = process.env.FS_TOKEN;
if (!TOKEN) { console.error('Defina FS_TOKEN.'); process.exit(1); }
const H = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };
const HOST = process.env.FS_HOST || 'https://firestore.googleapis.com'; // FS_HOST=http://127.0.0.1:8080 testa no emulador
const base = (p) => `${HOST}/v1/projects/${p}/databases/(default)/documents`;

async function req(url, opt = {}) {
  for (let t = 0; ; t++) {
    const r = await fetch(url, { headers: H, ...opt });
    if (r.ok) return r.json();
    const txt = await r.text();
    if ((r.status === 429 || r.status >= 500) && t < 4) { await new Promise(s => setTimeout(s, 2000 * (t + 1))); continue; }
    throw new Error(`${r.status} ${url}\n${txt.slice(0, 400)}`);
  }
}

async function colecoes(raiz, docPath) {
  const url = docPath ? `${raiz}/${docPath}:listCollectionIds` : `${raiz}:listCollectionIds`;
  const ids = [];
  let pageToken;
  do {
    const b = await req(url, { method: 'POST', body: JSON.stringify({ pageSize: 300, pageToken }) });
    ids.push(...(b.collectionIds || []));
    pageToken = b.nextPageToken;
  } while (pageToken);
  return ids;
}

// documentos de uma coleção (showMissing traz também docs que só têm subcoleções)
async function documentos(raiz, colPath) {
  const out = [];
  let pageToken = '';
  do {
    const b = await req(`${raiz}/${colPath}?pageSize=300&showMissing=true${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`);
    out.push(...(b.documents || []));
    pageToken = b.nextPageToken || '';
  } while (pageToken);
  return out;
}

async function backup(projeto) {
  const raiz = base(projeto);
  const docs = {}; // caminho relativo -> fields
  const visitar = async (colPath) => {
    for (const d of await documentos(raiz, colPath)) {
      const rel = d.name.split('/documents/')[1];
      if (d.createTime) docs[rel] = d.fields || {}; // sem createTime = doc que só tem subcoleções
      for (const sub of await colecoes(raiz, rel)) await visitar(`${rel}/${sub}`);
    }
  };
  const tops = await colecoes(raiz);
  for (const c of tops) { await visitar(c); console.log(`  ${c}`); }
  const pasta = path.resolve('backups');
  fs.mkdirSync(pasta, { recursive: true });
  const arq = path.join(pasta, `${projeto}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`);
  fs.writeFileSync(arq, JSON.stringify({ projeto, em: new Date().toISOString(), colecoes: tops, docs }, null, 1));
  const porCol = {};
  Object.keys(docs).forEach(k => { const c = k.split('/')[0]; porCol[c] = (porCol[c] || 0) + 1; });
  console.log(porCol);
  console.log(`Backup: ${Object.keys(docs).length} documentos -> ${arq}`);
}

async function copiar(arquivo, destino, soFaltando) {
  const { docs } = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const prefixo = `projects/${destino}/databases/(default)/documents/`;
  const caminhos = Object.keys(docs);
  // exists:false faz o Firestore recusar o lote inteiro se algum doc já existir; então grava um a um
  if (soFaltando) {
    let novos = 0;
    for (const c of caminhos) {
      const r = await fetch(`${HOST}/v1/projects/${destino}/databases/(default)/documents:commit`, { method: 'POST', headers: H,
        body: JSON.stringify({ writes: [{ update: { name: prefixo + c, fields: docs[c] }, currentDocument: { exists: false } }] }) });
      if (r.ok) { novos++; console.log(`  + ${c}`); }
      else if (r.status !== 400 && r.status !== 409 && r.status !== 404) throw new Error(`${r.status} ${c}\n${(await r.text()).slice(0, 300)}`);
    }
    console.log(`Gravados ${novos} documentos que faltavam (de ${caminhos.length}).`);
    return;
  }
  for (let i = 0; i < caminhos.length; i += 400) {
    const writes = caminhos.slice(i, i + 400).map(c => ({ update: { name: prefixo + c, fields: docs[c] } }));
    await req(`${HOST}/v1/projects/${destino}/databases/(default)/documents:commit`, {
      method: 'POST', body: JSON.stringify({ writes }),
    });
    console.log(`  ${Math.min(i + 400, caminhos.length)}/${caminhos.length}`);
  }
  console.log(`Copiados ${caminhos.length} documentos para ${destino}.`);
}

const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'backup' && a) await backup(a);
else if (cmd === 'copiar' && a && b) await copiar(a, b, process.argv.includes('--so-faltando'));
else { console.error('Uso: backup <projeto> | copiar <arquivo.json> <projeto-destino>'); process.exit(1); }

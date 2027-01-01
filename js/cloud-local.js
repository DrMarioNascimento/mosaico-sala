/* Mosaico Sala · Backend de ensaio (?ensaio)
   Mesma interface do Firebase, mas tudo fica no localStorage deste navegador.
   Abas diferentes = pessoas diferentes (cada aba tem seu uid na sessionStorage).
   Avisos entre abas pelo evento 'storage'. Nada sai do computador. */

const PREFIXO = 'mosaico-ensaio:';
const ouvintes = new Set();

function ler(chave) { try { return JSON.parse(localStorage.getItem(PREFIXO + chave) || 'null'); } catch { return null; } }
function gravar(chave, valor) {
  if (valor === null) localStorage.removeItem(PREFIXO + chave); else localStorage.setItem(PREFIXO + chave, JSON.stringify(valor));
  queueMicrotask(() => ouvintes.forEach(f => f(PREFIXO + chave)));
}
function chaves(prefixo) {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(PREFIXO + prefixo)) out.push(k.slice(PREFIXO.length)); }
  return out;
}
addEventListener('storage', e => { if (e.key && e.key.startsWith(PREFIXO)) ouvintes.forEach(f => f(e.key)); });

function observar(teste, emitir) {
  const f = k => { if (teste(k.slice(PREFIXO.length))) emitir(); };
  ouvintes.add(f); queueMicrotask(emitir);
  return () => ouvintes.delete(f);
}

const PERFIL = new URLSearchParams(location.search).get('perfil');
function meuUid() {
  const k = 'mosaico-ensaio-uid' + (PERFIL ? '-' + PERFIL : '');
  let u = sessionStorage.getItem(k);
  if (!u) { u = 'u' + Math.random().toString(36).slice(2, 10); sessionStorage.setItem(k, u); }
  return u;
}

export const backend = {
  modo: 'ensaio',
  manterPresenca(c) {
    const base = 'rooms/' + c;
    const criado = ler(base)?.createdAt;
    const enviar = () => {
      const atual = ler(base);
      if (atual?.status === 'open' && atual.createdAt === criado) gravar(base+'/sinais/atividade', { recebido:Date.now() });
    };
    enviar();
    const t = setInterval(enviar, 240000);
    return () => clearInterval(t);
  },
  async limparInativas() {
    const apagadas = [];
    for (const { codigo } of await this.listarMinhasSalas()) {
      const base = 'rooms/' + codigo;
      const s = ler(base);
      if (!s || s.owner !== meuUid()) continue;
      const tempos = chaves(base+'/').map(k=>{const v=ler(k);return v?.recebido || v?.entrouEm || v?.enviadoEm || 0;});
      const ultima = Math.max(s.createdAt || 0, s.atualizadoEm || 0, ...tempos);
      if (s.status === 'closed' || (ultima > 0 && Date.now()-ultima > 3600000)) {
        await this.apagarSala(codigo);
        apagadas.push(base);
      }
    }
    return apagadas;
  },
  async identificar() { return meuUid(); },
  entrarGoogle() { return Promise.resolve({ uid: meuUid(), email: 'ensaio@local' }); },
  sair() { return Promise.resolve(); },
  // No ensaio não há login de verdade: quem abre uma página de professor já está “dentro” (sem tela de entrar).
  async contaAtual() { return { uid: meuUid(), email: 'ensaio@local' }; },

  async criarSala(dados) {
    sessionStorage.setItem('mosaico-ensaio-conduz', '1');
    let c;
    do c = String(100000 + Math.floor(Math.random() * 900000)); while (ler('rooms/' + c));
    gravar('rooms/' + c, { ...dados, createdAt: Date.now(), expiresAt: Date.now() + 864e5 });
    return c;
  },
  async lerSala(c) { return ler('rooms/' + c); },
  observarSala(c, cb) { return observar(k => k === 'rooms/' + c, () => cb(ler('rooms/' + c))); },
  async atualizarSala(c, patch) { const s = ler('rooms/' + c); if (!s) throw new Error('Sala inexistente'); gravar('rooms/' + c, { ...s, ...patch, atualizadoEm:Date.now() }); },

  async lerMembro(c, uid) { return ler(`rooms/${c}/members/${uid}`); },
  async entrar(c, uid, nome) {
    const s = ler('rooms/' + c);
    if (!s || s.status === 'closed' || !s.entradaAberta) throw new Error('recusado');
    gravar(`rooms/${c}/members/${uid}`, { nome, entrouEm: Date.now() });
  },
  observarMembros(c, cb) {
    const p = `rooms/${c}/members/`;
    return observar(k => k.startsWith(p), () => cb(chaves(p).map(k => ({ uid: k.slice(p.length), ...ler(k) }))));
  },

  async gravarPacote(c, id, dados) { gravar(`rooms/${c}/pacotes/${id}`, dados); },
  observarPacote(c, id, cb) { const k0 = `rooms/${c}/pacotes/${id}`; return observar(k => k === k0, () => cb(ler(k0))); },

  async enviar(c, id, dados) {
    const k = `rooms/${c}/envios/${id}`;
    if (ler(k)) throw new Error('ja-enviado');
    const s = ler('rooms/' + c);
    if (!s || s.fase !== 'etapa' || s.etapaAtual !== dados.etapaId) {
      if (!(s && s.owner === dados.autor)) throw new Error('recusado');
    }
    gravar(k, { ...dados, enviadoEm: Date.now() });
  },
  observarEnvios(c, cb) {
    const p = `rooms/${c}/envios/`;
    return observar(k => k.startsWith(p), () => cb(chaves(p).map(k => ({ id: k.slice(p.length), ...ler(k) }))));
  },
  // biblioteca de ensaio: fica neste navegador
  async listarBiblioteca() {
    return chaves('biblioteca/').map(k => ({ id: k.slice(11), ...ler(k), minha: true })).sort((x, y) => y.atualizadoEm - x.atualizadoEm);
  },
  async lerBiblioteca(id) { const d = ler('biblioteca/' + id); return d ? { id, ...d } : null; },
  async salvarBiblioteca(id, { titulo, conteudo, compartilhada = false, autor = '', fechado = undefined, rascunho = undefined, modo = 'nova' }) {
    const novo = id || 'b' + Date.now().toString(36);
    const atual = ler('biblioteca/' + novo) || {};
    const corpo = modo === 'fechar'
      ? { conteudo, fechado: conteudo, rascunho: null }
      : modo === 'rascunho'
        ? { conteudo: atual.conteudo || conteudo, fechado: atual.fechado || null, rascunho: rascunho ?? conteudo }
        : { conteudo, fechado: fechado ?? null, rascunho: rascunho ?? null };
    gravar('biblioteca/' + novo, { owner: meuUid(), autor, titulo: modo === 'rascunho' ? (atual.titulo || titulo) : titulo, compartilhada: modo === 'rascunho' ? !!atual.compartilhada : !!compartilhada, atualizadoEm: Date.now(), ...corpo });
    return novo;
  },
  async apagarBiblioteca(id) { gravar('biblioteca/' + id, null); },
  async listarAplicacoes() {
    return chaves('aplicacoes/').map(k => ({ id: k.slice(11), ...ler(k) })).filter(x => x.owner === meuUid()).sort((a, b) => b.atualizadoEm - a.atualizadoEm);
  },
  async lerAplicacao(id) { const d = ler('aplicacoes/' + id); return d ? { id, ...d } : null; },
  async salvarAplicacao(id, dados) {
    const novo = id || 'ap' + Date.now().toString(36);
    gravar('aplicacoes/' + novo, { owner: meuUid(), autor: dados.autor || '', titulo: dados.titulo || '', turma: dados.turma || '', origemTipo: dados.origemTipo, origemId: dados.origemId, etapas: dados.etapas, atualizadoEm: Date.now() });
    return novo;
  },
  async apagarAplicacao(id) { gravar('aplicacoes/' + id, null); },
  // manual de ensaio: só existe se alguém publicou neste navegador (Administração → Publicar manual)
  async lerManual() { return ler('manual/atual'); },
  async salvarManual({ html, versao = '', autor = '' }) { gravar('manual/atual', { html, versao, autor, atualizadoEm: Date.now() }); },
  async listarTodaBiblioteca() { return chaves('biblioteca/').map(k => ({ id: k.slice(11), ...ler(k) })).sort((x, y) => y.atualizadoEm - x.atualizadoEm); },
  async listarMinhasSalas() { return chaves('rooms/').filter(k => k.split('/').length === 2).map(k => ({ k, x: ler(k) || {} })).filter(({ x }) => x.owner === meuUid()).map(({ k, x }) => ({ codigo: k.slice(6), status: x.status, venceEm: x.expiresAt || 0, criadaEm: x.createdAt || 0, titulo: x.publico?.titulo || '', participantes: Object.keys(x.nomes || {}).length })); },
  async listarSalas() {
    return chaves('rooms/').filter(k => k.split('/').length === 2).map(k => { const x = ler(k) || {}; return { codigo: k.slice(6), owner: x.owner, status: x.status, fase: x.fase || '', titulo: x.publico?.titulo || '',
      participantes: Object.keys(x.nomes || {}).length, criadaEm: x.createdAt || 0, venceEm: x.expiresAt || 0 }; }).sort((x, y) => y.criadaEm - x.criadaEm);
  },
  async lerMestres() { return ler('config/mestres')?.emails || []; },
  async salvarMestres(emails) { gravar('config/mestres', { emails }); },
  async apagarSala(c) { chaves(`rooms/${c}`).forEach(k => gravar(k, null)); }
};

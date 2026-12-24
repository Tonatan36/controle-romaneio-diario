/* Testes da aba "Voltou sem entregar" (lista dos lançamentos + observação).
   Rodar: node --test tests/*.test.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const v = require('../voltou-sem-entregar.js');

const hoje = '2026-12-24';
const lancamentos = [
  { id: 1, data: hoje, turno: 'MANHÃ', motorista: 'CARLOS', pedido: '030301', cliente: 'CLIENTE A', valor: 500, observacao: '', statusEntrega: 'PENDENTE' },
  { id: 2, data: hoje, turno: 'TARDE', motorista: 'JOÃO', pedido: '030302', cliente: 'CLIENTE B', valor: 300, observacao: '', statusEntrega: 'PENDENTE' },
  { id: 3, data: '2026-12-23', turno: 'MANHÃ', motorista: 'CARLOS', pedido: '030200', cliente: 'CLIENTE C', valor: 100, observacao: '', statusEntrega: 'NÃO ENTREGUE' },
  { id: 4, data: '2026-12-20', turno: 'MANHÃ', motorista: 'CARLOS', pedido: '030100', cliente: 'CLIENTE D', valor: 100, observacao: '', statusEntrega: 'ENTREGUE' }
];

test('aba abre com os lançamentos de hoje, sem pedir produto nem outros dados', () => {
  const linhas = v.selecionar(lancamentos, {}, hoje);
  assert.deepStrictEqual(linhas.map(l => l.pedido), ['030301', '030302']);
  assert.ok(linhas.every(l => l.situacao === 'sem-observacao' && l.observacao === ''));
});

test('só a observação é exigida', () => {
  assert.deepStrictEqual(v.validarObservacao('Cliente ausente, portão fechado'), []);
  assert.deepStrictEqual(v.validarObservacao('  '), ['observação']);
});

test('salvar observação liga ao lançamento existente e nasce pendente', () => {
  const regs = v.salvarObservacao({}, lancamentos[0], 'Cliente ausente', hoje);
  assert.strictEqual(regs['1'].situacao, 'pendente');
  assert.strictEqual(regs['1'].cliente, 'CLIENTE A');
  assert.strictEqual(regs['1'].pedido, '030301');
  const linhas = v.selecionar(lancamentos, regs, hoje);
  assert.strictEqual(linhas[0].id, '1'); // pendência primeiro
  assert.strictEqual(linhas[0].observacao, 'Cliente ausente');
});

test('pendência de ontem reaparece hoje; resolvido antigo sai da lista', () => {
  let regs = v.salvarObservacao({}, lancamentos[2], 'Endereço errado', '2026-12-23');
  let linhas = v.selecionar(lancamentos, regs, hoje);
  assert.ok(linhas.some(l => l.id === '3' && l.situacao === 'pendente'));
  assert.strictEqual(v.diasPendente(regs['3'], hoje), 1);
  regs = v.resolver(regs, 3, 'devolvido', hoje);
  linhas = v.selecionar(lancamentos, regs, hoje);
  assert.ok(!linhas.some(l => l.id === '3'));
});

test('pode entregar, devolver e reabrir pela aba', () => {
  let regs = v.salvarObservacao({}, lancamentos[0], 'Recusou', hoje);
  regs = v.resolver(regs, 1, 'entregue', '2026-12-26');
  assert.strictEqual(regs['1'].situacao, 'entregue');
  regs = v.resolver(regs, 1, 'pendente');
  assert.strictEqual(regs['1'].resolvidoEm, '');
  assert.strictEqual(v.resolver(regs, 1, 'qualquer')['1'].situacao, 'pendente');
});

test('atualizar a entrega para ENTREGUE no romaneio resolve a pendência (só leitura)', () => {
  const regs = v.salvarObservacao({}, lancamentos[0], 'Cliente ausente', hoje);
  const depois = lancamentos.map(l => l.id === 1 ? { ...l, statusEntrega: 'ENTREGUE' } : l);
  const sinc = v.sincronizarComRomaneio(regs, depois, '2026-12-26');
  assert.strictEqual(sinc.mudou, true);
  assert.strictEqual(sinc.registros['1'].situacao, 'entregue');
  const semMudanca = v.sincronizarComRomaneio(regs, lancamentos, hoje);
  assert.strictEqual(semMudanca.mudou, false);
});

test('texto do usuário é escapado antes de ir para a tela', () => {
  assert.strictEqual(v.escapar('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
});

test('painel não tem campo de produto/cliente/motivo; só lista + observação; não imprime', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const painel = html.slice(html.indexOf('id="tab-voltou"'), html.indexOf('id="crm-workspace"'));
  for (const id of ['voltou-cliente', 'voltou-produto', 'voltou-motivo', 'voltou-data', 'voltou-quantidade', 'voltou-recebido', 'form-voltou', 'voltou-filtro']) {
    assert.ok(!painel.includes(`id="${id}"`), id + ' não deveria existir');
  }
  assert.ok(painel.includes('id="tbody-voltou"'));
  assert.ok(painel.includes('Observação: por que não foi entregue?'));
  assert.ok(html.includes('<section id="tab-voltou" class="tab-panel no-print">'));
  assert.ok(html.includes('.tab-panel { display: none !important; }'));
  assert.ok(html.includes('#tab-impressao { display: block !important; }'));
  const impressao = html.slice(html.indexOf('id="tab-impressao"'), html.indexOf('id="tab-excel"'));
  assert.ok(!impressao.includes('tab-voltou') && !impressao.includes('voltou-selo'));
});

test('selo de pendência na aba do romaneio é visual, no-print e some ao resolver', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'voltou-sem-entregar.js'), 'utf8');
  assert.ok(js.includes("document.querySelectorAll('#tbody-cadastro tr[id^=\"row-\"]')"));
  assert.ok(js.includes("selo.className = 'no-print'"));
  assert.ok(js.includes('data-voltou-selo'));
  assert.ok(js.includes('selo.remove()'));
  // Leitura do romaneio é somente leitura: nada de readwrite nem escrita no Supabase.
  assert.ok(js.includes("db.transaction(DB_STORE, 'readonly')"));
  assert.ok(!js.includes('readwrite'));
  assert.ok(!js.includes('supabase.co'));
});

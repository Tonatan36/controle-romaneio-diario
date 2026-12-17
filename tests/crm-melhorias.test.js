/* Testes sintéticos das melhorias do CRM. Rodar: node --test tests/*.test.js */
const test = require('node:test');
const assert = require('node:assert');
const crm = require('../crm-melhorias.js');

const HOJE = '2026-12-17';
const itens = [
  { id: 1, cliente: 'Cliente A', telefone: '83999990001', categoria: 'VERGALHÃO', etapa_kanban: 'PROPOSTA', data: '2026-12-15', valor: 800, temperatura: 'MORNO', vendedor: 'Ewerton' },
  { id: 2, cliente: 'Cliente B', telefone: '83999990002', categoria: 'TELHA', etapa_kanban: 'NEGOCIACAO', data: '2026-12-10', valor: 300, temperatura: 'MORNO', vendedor: 'Ewerton' },
  { id: 3, cliente: 'Cliente C', telefone: '83999990003', categoria: 'METALON', etapa_kanban: 'FECHAMENTO', data: HOJE, valor: 1200, temperatura: 'QUENTE', vendedor: 'Ewerton' },
  { id: 4, cliente: 'Cliente D', telefone: '83999990004', categoria: 'CANTONEIRA', etapa_kanban: 'QUALIFICACAO', data: HOJE, valor: 100, temperatura: 'MORNO', vendedor: 'Ewerton' },
  { id: 5, cliente: 'Cliente E', telefone: '83999990005', categoria: 'TUBO', etapa_kanban: 'PERDIDO', data: HOJE, valor: 450, temperatura: 'FRIO', vendedor: 'Ewerton' }
];

test('funil Kanban conta e soma por etapa', () => {
  const f = crm.funil(itens);
  assert.strictEqual(f.PROPOSTA.qtd, 1);
  assert.strictEqual(f.FECHAMENTO.valor, 1200);
  assert.strictEqual(f.PERDIDO.qtd, 1);
});

test('follow-up pega aberto há 2 dias ou mais, mais parado primeiro', () => {
  const lista = crm.followups(itens, HOJE, 2);
  assert.deepStrictEqual(lista.map(i => i.id), [2, 1]);
  assert.strictEqual(lista[1].diasParado, 2);
});

test('temperatura: recente e valor alto é quente, parado há 15+ é frio', () => {
  assert.strictEqual(crm.temperatura({ etapa_kanban: 'PROPOSTA', data: HOJE, valor: 900 }, HOJE), 'QUENTE');
  assert.strictEqual(crm.temperatura({ etapa_kanban: 'PROPOSTA', data: '2026-11-20', valor: 9000 }, HOJE), 'FRIO');
});

test('resumo do dia', () => {
  const r = crm.resumoDia(itens, HOJE);
  assert.strictEqual(r.fechadosQtd, 1);
  assert.strictEqual(r.fechadosValor, 1200);
  assert.strictEqual(r.abertosQtd, 3);
  assert.strictEqual(r.followupQtd, 2);
  assert.strictEqual(r.perdidosQtd, 1);
});

test('busca rápida por nome sem acento, produto e telefone', () => {
  assert.strictEqual(crm.buscaRapida(itens, 'vergalhao').length, 1);
  assert.strictEqual(crm.buscaRapida(itens, 'cliente b').length, 1);
  assert.strictEqual(crm.buscaRapida(itens, '99990003').length, 1);
  assert.strictEqual(crm.buscaRapida(itens, '').length, itens.length);
});

test('mensagem pronta só gera texto, sem preço nem envio', () => {
  const msg = crm.mensagemPronta(itens[0], 'Ewerton');
  assert.ok(msg.includes('Cliente A'));
  assert.ok(!msg.includes('800'));
  assert.ok(!/https?:|whatsapp:\/\//i.test(msg));
});

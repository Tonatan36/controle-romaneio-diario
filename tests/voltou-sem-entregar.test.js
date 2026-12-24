/* Testes da aba "Voltou sem entregar". Rodar: node --test tests/*.test.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const v = require('../voltou-sem-entregar.js');

const base = { data: '2026-12-24', cliente: 'Cliente A', produto: 'Vergalhão 10mm', quantidade: 5, motivo: 'Cliente ausente', recebidoPor: 'Loja', observacao: 'Portão fechado' };

test('validação exige data, cliente, produto, quantidade e motivo válido', () => {
  assert.deepStrictEqual(v.validar(base), []);
  assert.ok(v.validar({ ...base, cliente: ' ' }).includes('cliente'));
  assert.ok(v.validar({ ...base, quantidade: 0 }).includes('quantidade'));
  assert.ok(v.validar({ ...base, motivo: 'Inventado' }).includes('motivo'));
});

test('lançamento nasce pendente e pode ser entregue, devolvido e reaberto', () => {
  const item = v.criar(base, 123);
  assert.strictEqual(item.situacao, 'pendente');
  assert.strictEqual(v.resolver(item, 'entregue', '2026-12-26').situacao, 'entregue');
  assert.strictEqual(v.resolver(item, 'devolvido', '2026-12-26').resolvidoEm, '2026-12-26');
  assert.strictEqual(v.resolver(v.resolver(item, 'entregue', '2026-12-26'), 'pendente').resolvidoEm, '');
  assert.strictEqual(v.resolver(item, 'qualquer').situacao, 'pendente');
});

test('pendência de ontem continua na lista de pendentes (reaparece no dia seguinte)', () => {
  const ontem = v.criar({ ...base, data: '2026-12-23' }, 1);
  const resolvido = v.resolver(v.criar(base, 2), 'entregue', '2026-12-24');
  assert.deepStrictEqual(v.filtrar([resolvido, ontem], 'pendentes').map(i => i.id), ['1']);
  assert.strictEqual(v.diasPendente(ontem, '2026-12-24'), 1);
});

test('texto do usuário é escapado antes de ir para a tela', () => {
  assert.strictEqual(v.escapar('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
});

test('aba nova não sai na impressão: painel é tab-panel + no-print e o CSS atual só imprime #tab-impressao', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('<section id="tab-voltou" class="tab-panel no-print">'));
  assert.ok(html.includes('.tab-panel { display: none !important; }'));
  assert.ok(html.includes('#tab-impressao { display: block !important; }'));
  const impressao = html.slice(html.indexOf('id="tab-impressao"'), html.indexOf('id="tab-excel"'));
  assert.ok(!impressao.includes('tab-voltou'));
});

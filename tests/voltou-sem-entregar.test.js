/* Testes da aba "Voltou sem entregar" (versão simples: 3 campos).
   Rodar: node --test tests/*.test.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const v = require('../voltou-sem-entregar.js');

const base = { cliente: 'Cliente A', produto: '5 vergalhão 10mm — portão fechado', motivo: 'Cliente ausente' };

test('validação só exige cliente, o que voltou e motivo válido', () => {
  assert.deepStrictEqual(v.validar(base), []);
  assert.ok(v.validar({ ...base, cliente: ' ' }).includes('cliente'));
  assert.ok(v.validar({ ...base, produto: '' }).includes('o que voltou'));
  assert.ok(v.validar({ ...base, motivo: 'Inventado' }).includes('motivo'));
  // Sem data, quantidade, recebido por nem observação: continua válido.
  assert.deepStrictEqual(v.validar({ cliente: 'A', produto: 'B', motivo: 'Recusou' }), []);
});

test('data entra sozinha e lançamento nasce pendente, sem campos extras', () => {
  const item = v.criar(base, 123, '2026-12-24');
  assert.strictEqual(item.data, '2026-12-24');
  assert.strictEqual(item.situacao, 'pendente');
  assert.deepStrictEqual(Object.keys(item).sort(),
    ['cliente', 'data', 'id', 'motivo', 'produto', 'resolvidoEm', 'situacao']);
});

test('pode ser entregue, devolvido e reaberto', () => {
  const item = v.criar(base, 123, '2026-12-24');
  assert.strictEqual(v.resolver(item, 'entregue', '2026-12-26').situacao, 'entregue');
  assert.strictEqual(v.resolver(item, 'devolvido', '2026-12-26').resolvidoEm, '2026-12-26');
  assert.strictEqual(v.resolver(v.resolver(item, 'entregue', '2026-12-26'), 'pendente').resolvidoEm, '');
  assert.strictEqual(v.resolver(item, 'qualquer').situacao, 'pendente');
});

test('pendência de ontem continua na lista de pendentes (reaparece no dia seguinte)', () => {
  const ontem = v.criar(base, 1, '2026-12-23');
  const resolvido = v.resolver(v.criar(base, 2, '2026-12-24'), 'entregue', '2026-12-24');
  assert.deepStrictEqual(v.filtrar([resolvido, ontem], 'pendentes').map(i => i.id), ['1']);
  assert.strictEqual(v.diasPendente(ontem, '2026-12-24'), 1);
});

test('texto do usuário é escapado antes de ir para a tela', () => {
  assert.strictEqual(v.escapar('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
});

test('formulário tem só cliente, o que voltou e motivo; aba não sai na impressão', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const painel = html.slice(html.indexOf('id="tab-voltou"'), html.indexOf('id="crm-workspace"'));
  for (const id of ['voltou-cliente', 'voltou-produto', 'voltou-motivo']) {
    assert.ok(painel.includes(`id="${id}"`), id);
  }
  for (const id of ['voltou-data', 'voltou-quantidade', 'voltou-recebido', 'voltou-obs']) {
    assert.ok(!painel.includes(`id="${id}"`), id + ' deveria ter saído');
  }
  assert.ok(html.includes('<section id="tab-voltou" class="tab-panel no-print">'));
  assert.ok(html.includes('.tab-panel { display: none !important; }'));
  assert.ok(html.includes('#tab-impressao { display: block !important; }'));
  const impressao = html.slice(html.indexOf('id="tab-impressao"'), html.indexOf('id="tab-excel"'));
  assert.ok(!impressao.includes('tab-voltou'));
});

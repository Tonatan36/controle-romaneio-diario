const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('campo Bairro no formulário ao lado do Valor', () => {
  const iValor = html.indexOf('id="valor"');
  const iBairro = html.indexOf('id="bairro"');
  const iObs = html.indexOf('id="observacao"');
  assert.ok(iValor > -1 && iBairro > iValor && iObs > iBairro);
});

test('coluna Bairro entre Valor e Observação nas 3 tabelas', () => {
  const padrao = /<th class="num">Valor<\/th>\s*<th>Bairro<\/th>\s*<th>Observação<\/th>/g;
  assert.equal((html.match(padrao) || []).length, 3);
});

test('célula Bairro entre Valor e Observação nas 3 renderizações', () => {
  const padrao = /formatarMoeda\(item\.valor\)[\s\S]{0,120}bairroDoItem\(item\)[\s\S]{0,120}item\.observacao/g;
  assert.ok((html.match(padrao) || []).length >= 3);
});

test('impressão compacta com larguras fixas somando 100%', () => {
  assert.match(html, /#tab-impressao table \{ table-layout: fixed; \}/);
  const colgroup = html.match(/<colgroup>([\s\S]*?)<\/colgroup>/)[1];
  const larguras = [...colgroup.matchAll(/width: (\d+)%/g)].map(m => Number(m[1]));
  assert.equal(larguras.length, 8);
  assert.equal(larguras.reduce((a, b) => a + b, 0), 100);
});

test('bairro sincroniza pela tabela romaneios com fallback sem a coluna', () => {
  assert.match(html, /bairro: \(row\.bairro \|\| ''\)\.toUpperCase\(\)/);
  assert.match(html, /bairro: bairroDoItem\(item\)/);
  assert.match(html, /const semBairro = payload\.map/);
});

test('busca, Excel e edição inline incluem bairro', () => {
  assert.match(html, /bairroDoItem\(i\)\.includes\(termoBusca\)/);
  assert.match(html, /bairro: \{ label: 'BAIRRO'/);
  assert.match(html, /data-field="bairro"/);
  assert.match(html, /value="bairro" checked/);
});

test('bairro preenche pelo código do cliente', () => {
  assert.match(html, /if \(encontrado\.bairro\) bairroInput\.value = encontrado\.bairro;/);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function funcoesPuras() {
  const inicio = html.indexOf('// WHATSAPP-PDF-INICIO');
  const fim = html.indexOf('// WHATSAPP-PDF-FIM');
  assert.ok(inicio > -1 && fim > inicio);
  const codigo = html.slice(inicio, fim);
  return new Function(`${codigo}; return { montarResumoRomaneioWhats, nomeArquivoRomaneioPdf, gerarPdfRomaneioBytes };`)();
}

const meta = {
  dataISO: '2026-12-28', dataBR: '28/12/2026', hora: '14:43:29',
  turno: 'MANHÃ', motorista: 'EDUARDO', quantidade: 2, totalFormatado: 'R$ 4.158,20'
};

test('botão WhatsApp ao lado de Exportar para Excel e na aba Impressão', () => {
  assert.match(html, /data-tab="tab-excel">4\. Exportar para Excel<\/button>\s*<button[^>]*btn-compartilhar-whatsapp/);
  assert.equal((html.match(/btn-compartilhar-whatsapp/g) || []).length >= 3, true);
  assert.match(html, /id="btn-imprimir"[\s\S]{0,400}btn-compartilhar-whatsapp/);
});

test('compartilha só itens do filtro da impressão, com bairro', () => {
  assert.match(html, /function obterItensImpressao\(\)[\s\S]{0,400}filtroData\.value[\s\S]{0,200}filtroTurno\.value[\s\S]{0,200}filtroMotorista\.value/);
  assert.match(html, /const itens = obterItensImpressao\(\);/);
  assert.match(html, /bairroDoItem\(item\) \|\| '-'/);
});

test('sem número inventado nem envio automático', () => {
  assert.match(html, /navigator\.canShare\(\{ files: \[arquivo\] \}\)/);
  assert.match(html, /navigator\.share\(\{ files: \[arquivo\]/);
  assert.match(html, /https:\/\/wa\.me\/\?text=/);
  assert.doesNotMatch(html, /wa\.me\/\d/);
});

test('resumo e nome do arquivo usam o filtro', () => {
  const { montarResumoRomaneioWhats, nomeArquivoRomaneioPdf } = funcoesPuras();
  const resumo = montarResumoRomaneioWhats(meta);
  assert.match(resumo, /28\/12\/2026/);
  assert.match(resumo, /EDUARDO/);
  assert.equal(nomeArquivoRomaneioPdf(meta), 'romaneio-2026-12-28-manha-eduardo.pdf');
});

test('PDF gerado é válido na estrutura e contém bairro/cliente', () => {
  const { gerarPdfRomaneioBytes } = funcoesPuras();
  const linhas = [
    ['125970', 'MANHÃ', 'EDUARDO', 'LUIZ DIEGO CUNHA REGIS', 'R$ 1.664,60', 'ERNESTO GEISEL', 'PAGO', ''],
    ['125957', 'MANHÃ', 'EDUARDO', 'DIEGO LUIZ FERREIRA DA SILVA', 'R$ 2.493,60', 'BANCÁRIOS', 'PAGO', '']
  ];
  const bytes = gerarPdfRomaneioBytes(linhas, meta);
  const texto = Buffer.from(bytes).toString('latin1');
  assert.ok(texto.startsWith('%PDF-1.4'));
  assert.match(texto, /ROMANEIO DE ENTREGA/);
  assert.match(texto, /Bairro/);
  assert.match(texto, /ERNESTO GEISEL/);
  assert.match(texto, /xref/);
  assert.ok(texto.trimEnd().endsWith('%%EOF'));
});

test('PDF pagina com muitos pedidos', () => {
  const { gerarPdfRomaneioBytes } = funcoesPuras();
  const linhas = Array.from({ length: 60 }, (_, i) => [
    String(126000 + i), 'TARDE', 'EDUARDO', `CLIENTE NUMERO ${i} COM NOME LONGO PARA QUEBRAR`,
    'R$ 100,00', 'BAIRRO TESTE', 'PAGO', ''
  ]);
  const texto = Buffer.from(gerarPdfRomaneioBytes(linhas, { ...meta, quantidade: 60 })).toString('latin1');
  assert.ok((texto.match(/\/Type \/Page[^s]/g) || []).length >= 2);
});

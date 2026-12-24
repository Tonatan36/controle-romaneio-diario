/* Aba "Voltou sem entregar" — observação interna, lançamento rápido.
   Só 3 campos: cliente, o que voltou (texto livre) e motivo curto.
   A data entra sozinha. Acréscimo isolado: não altera o romaneio,
   o CRM nem a impressão (painel tab-panel + no-print).
   Armazenamento: localStorage deste navegador (chave própria).
   Não sincroniza entre computadores e não grava no Supabase. */
(function () {
  'use strict';
  var CHAVE = 'voltou_sem_entregar_v1';
  var MOTIVOS = ['Cliente ausente', 'Endereço errado', 'Recusou', 'Avaria', 'Outro'];

  function validar(d) {
    var erros = [];
    if (!d || !String(d.cliente || '').trim()) erros.push('cliente');
    if (!d || !String(d.produto || '').trim()) erros.push('o que voltou');
    if (!d || MOTIVOS.indexOf(d.motivo) === -1) erros.push('motivo');
    return erros;
  }

  function criar(d, agora, hoje) {
    return {
      id: String(agora || Date.now()),
      data: d.data || hoje || '',
      cliente: String(d.cliente).trim(),
      produto: String(d.produto).trim(),
      motivo: d.motivo,
      situacao: 'pendente',
      resolvidoEm: ''
    };
  }

  function resolver(item, situacao, hoje) {
    if (situacao !== 'entregue' && situacao !== 'devolvido' && situacao !== 'pendente') return item;
    var copia = Object.assign({}, item);
    copia.situacao = situacao;
    copia.resolvidoEm = situacao === 'pendente' ? '' : (hoje || '');
    return copia;
  }

  function diasPendente(item, hoje) {
    var a = new Date(item.data + 'T12:00:00');
    var b = new Date(hoje + 'T12:00:00');
    return Math.max(0, Math.round((b - a) / 86400000));
  }

  /* Pendências de qualquer dia continuam aparecendo (reaparecem no dia seguinte). */
  function filtrar(itens, filtro) {
    var lista = (itens || []).slice();
    if (filtro === 'pendentes') lista = lista.filter(function (i) { return i.situacao === 'pendente'; });
    if (filtro === 'resolvidos') lista = lista.filter(function (i) { return i.situacao !== 'pendente'; });
    return lista.sort(function (a, b) {
      if (a.situacao === 'pendente' && b.situacao !== 'pendente') return -1;
      if (a.situacao !== 'pendente' && b.situacao === 'pendente') return 1;
      return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0);
    });
  }

  function escapar(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var api = { CHAVE: CHAVE, MOTIVOS: MOTIVOS, validar: validar, criar: criar, resolver: resolver, diasPendente: diasPendente, filtrar: filtrar, escapar: escapar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  function hojeLocal() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function ler() {
    try { var v = JSON.parse(localStorage.getItem(CHAVE) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function gravar(itens) { localStorage.setItem(CHAVE, JSON.stringify(itens)); }

  var form = document.getElementById('form-voltou');
  if (!form) return;
  var filtro = document.getElementById('voltou-filtro');
  var tbody = document.getElementById('tbody-voltou');
  var resumo = document.getElementById('voltou-resumo');
  var feedback = document.getElementById('voltou-feedback');

  function rotuloSituacao(item) {
    if (item.situacao === 'entregue') return 'Entregue depois' + (item.resolvidoEm ? ' (' + item.resolvidoEm.split('-').reverse().join('/') + ')' : '');
    if (item.situacao === 'devolvido') return 'Cancelado / devolvido ao estoque' + (item.resolvidoEm ? ' (' + item.resolvidoEm.split('-').reverse().join('/') + ')' : '');
    var dias = diasPendente(item, hojeLocal());
    return 'Pendente' + (dias > 0 ? ' há ' + dias + (dias === 1 ? ' dia' : ' dias') : '');
  }

  function renderizar() {
    var itens = ler();
    var lista = filtrar(itens, filtro.value);
    tbody.innerHTML = lista.map(function (i) {
      var acoes = i.situacao === 'pendente'
        ? '<button type="button" data-voltou-acao="entregue" data-id="' + escapar(i.id) + '">Entregue</button> ' +
          '<button type="button" data-voltou-acao="devolvido" data-id="' + escapar(i.id) + '">Devolvido ao estoque</button>'
        : '<button type="button" data-voltou-acao="pendente" data-id="' + escapar(i.id) + '">Reabrir</button>';
      /* Lançamentos antigos podem ter observação separada: mostra junto, sem perder nada. */
      var oQueVoltou = i.produto + (i.observacao ? ' — ' + i.observacao : '');
      return '<tr><td>' + escapar(String(i.data || '').split('-').reverse().join('/')) + '</td><td>' + escapar(i.cliente) + '</td><td>' +
        escapar(oQueVoltou) + '</td><td>' + escapar(i.motivo) + '</td><td>' + escapar(rotuloSituacao(i)) +
        '</td><td class="no-print">' + acoes + '</td></tr>';
    }).join('') || '<tr><td colspan="6">Nenhum lançamento aqui.</td></tr>';
    var pendentes = itens.filter(function (i) { return i.situacao === 'pendente'; }).length;
    resumo.textContent = 'Pendências: ' + pendentes;
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var dados = {
      cliente: document.getElementById('voltou-cliente').value,
      produto: document.getElementById('voltou-produto').value,
      motivo: document.getElementById('voltou-motivo').value
    };
    var erros = validar(dados);
    if (erros.length) { feedback.textContent = 'Confira: ' + erros.join(', ') + '.'; return; }
    var itens = ler();
    itens.push(criar(dados, Date.now(), hojeLocal()));
    gravar(itens);
    form.reset();
    feedback.textContent = 'Volta lançada como pendência (não sai na impressão).';
    renderizar();
    document.getElementById('voltou-cliente').focus();
  });

  tbody.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-voltou-acao]');
    if (!btn) return;
    var itens = ler().map(function (i) {
      return i.id === btn.dataset.id ? resolver(i, btn.dataset.voltouAcao, hojeLocal()) : i;
    });
    gravar(itens);
    renderizar();
  });
  filtro.addEventListener('change', renderizar);
  renderizar();
})();

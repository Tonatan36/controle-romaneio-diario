/* Aba "Voltou sem entregar" — observação interna, sem redigitar nada.
   A aba já abre com os lançamentos existentes do romaneio (os de hoje,
   mais as pendências de dias anteriores). Quem recebeu a volta só
   escreve a observação do porquê não foi entregue. Sem campo de
   produto, cliente, motivo nem outros dados.
   Leitura: IndexedDB do romaneio (RomaneioEntregasDB / entregas),
   somente leitura — nada é escrito de volta no romaneio, no CRM,
   no Supabase nem na impressão (painel tab-panel + no-print).
   Na aba do romaneio, o lançamento com observação ganha só um selo
   visual "⏳ Pendente — voltou sem entregar" (classe no-print, na
   coluna de status que já não imprime), injetado por este arquivo
   sem alterar o código/fluxo atual. O selo some quando a entrega é
   atualizada para ENTREGUE no romaneio ou resolvida nesta aba.
   As observações ficam em localStorage deste navegador (chave
   própria), ligadas ao id do lançamento. Não sincronizam entre
   computadores. */
(function () {
  'use strict';
  var CHAVE = 'voltou_sem_entregar_obs_v1';
  var DB_NOME = 'RomaneioEntregasDB';
  var DB_STORE = 'entregas';
  var SELO_TEXTO = '⏳ Pendente — voltou sem entregar';

  function validarObservacao(texto) {
    return String(texto || '').trim() ? [] : ['observação'];
  }

  /* Registro da volta, ligado ao lançamento já existente.
     Guarda só o necessário para a pendência reaparecer nos dias
     seguintes mesmo se o lançamento sair da lista do dia. */
  function salvarObservacao(registros, lancamento, texto, hoje) {
    var copia = Object.assign({}, registros || {});
    var anterior = copia[String(lancamento.id)] || {};
    var situacao = anterior.situacao && anterior.situacao !== 'pendente' ? anterior.situacao : 'pendente';
    copia[String(lancamento.id)] = {
      lancamentoId: String(lancamento.id),
      pedido: String(lancamento.pedido || ''),
      cliente: String(lancamento.cliente || ''),
      motorista: String(lancamento.motorista || ''),
      turno: String(lancamento.turno || ''),
      dataLancamento: String(lancamento.data || ''),
      observacao: String(texto).trim(),
      dataVolta: anterior.dataVolta || hoje || '',
      situacao: situacao,
      resolvidoEm: situacao === 'pendente' ? '' : (anterior.resolvidoEm || '')
    };
    return copia;
  }

  function resolver(registros, lancamentoId, situacao, hoje) {
    if (situacao !== 'entregue' && situacao !== 'devolvido' && situacao !== 'pendente') return registros;
    var copia = Object.assign({}, registros || {});
    var atual = copia[String(lancamentoId)];
    if (!atual) return registros;
    copia[String(lancamentoId)] = Object.assign({}, atual, {
      situacao: situacao,
      resolvidoEm: situacao === 'pendente' ? '' : (hoje || '')
    });
    return copia;
  }

  /* "Até atualizar a entrega": se o lançamento foi marcado ENTREGUE
     no romaneio, a pendência da volta se resolve sozinha. Só lê o
     status; não escreve nada no romaneio. */
  function sincronizarComRomaneio(registros, lancamentos, hoje) {
    var copia = Object.assign({}, registros || {});
    var mudou = false;
    (lancamentos || []).forEach(function (l) {
      var r = copia[String(l.id)];
      if (r && r.situacao === 'pendente' && String(l.statusEntrega || '').toUpperCase() === 'ENTREGUE') {
        copia[String(l.id)] = Object.assign({}, r, { situacao: 'entregue', resolvidoEm: hoje || '' });
        mudou = true;
      }
    });
    return { registros: copia, mudou: mudou };
  }

  function diasPendente(registro, hoje) {
    var a = new Date((registro.dataVolta || registro.dataLancamento) + 'T12:00:00');
    var b = new Date(hoje + 'T12:00:00');
    if (isNaN(a) || isNaN(b)) return 0;
    return Math.max(0, Math.round((b - a) / 86400000));
  }

  /* O que a aba mostra ao abrir: lançamentos de hoje (para só pôr a
     observação) + pendências de dias anteriores (reaparecem até
     entregar ou devolver ao estoque). Resolvido de dia anterior sai
     da lista. Pendências primeiro, depois os de hoje. */
  function selecionar(lancamentos, registros, hoje) {
    var porId = {};
    (lancamentos || []).forEach(function (l) { porId[String(l.id)] = l; });
    var linhas = [];
    var vistos = {};
    Object.keys(registros || {}).forEach(function (id) {
      var r = registros[id];
      var l = porId[id];
      var deHoje = l && l.data === hoje;
      if (r.situacao !== 'pendente' && !deHoje) return;
      vistos[id] = true;
      linhas.push({
        id: id,
        pedido: (l && l.pedido) || r.pedido || '',
        cliente: (l && l.cliente) || r.cliente || '',
        motorista: (l && l.motorista) || r.motorista || '',
        turno: (l && l.turno) || r.turno || '',
        dataLancamento: (l && l.data) || r.dataLancamento || '',
        observacao: r.observacao || '',
        dataVolta: r.dataVolta || '',
        situacao: r.situacao,
        resolvidoEm: r.resolvidoEm || ''
      });
    });
    (lancamentos || []).forEach(function (l) {
      if (l.data !== hoje || vistos[String(l.id)]) return;
      linhas.push({
        id: String(l.id),
        pedido: l.pedido || '',
        cliente: l.cliente || '',
        motorista: l.motorista || '',
        turno: l.turno || '',
        dataLancamento: l.data || '',
        observacao: '',
        dataVolta: '',
        situacao: 'sem-observacao',
        resolvidoEm: ''
      });
    });
    var ordem = { pendente: 0, 'sem-observacao': 1, entregue: 2, devolvido: 2 };
    return linhas.sort(function (a, b) {
      if (ordem[a.situacao] !== ordem[b.situacao]) return ordem[a.situacao] - ordem[b.situacao];
      if (a.dataLancamento !== b.dataLancamento) return a.dataLancamento < b.dataLancamento ? -1 : 1;
      return String(a.pedido) < String(b.pedido) ? -1 : 1;
    });
  }

  function escapar(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var api = {
    CHAVE: CHAVE, DB_NOME: DB_NOME, DB_STORE: DB_STORE, SELO_TEXTO: SELO_TEXTO,
    validarObservacao: validarObservacao, salvarObservacao: salvarObservacao,
    resolver: resolver, sincronizarComRomaneio: sincronizarComRomaneio,
    diasPendente: diasPendente, selecionar: selecionar, escapar: escapar
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  function hojeLocal() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function lerRegistros() {
    try { var v = JSON.parse(localStorage.getItem(CHAVE) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
    catch (e) { return {}; }
  }
  function gravarRegistros(registros) { localStorage.setItem(CHAVE, JSON.stringify(registros)); }

  /* Somente leitura dos lançamentos que o romaneio já guardou.
     Não cria banco nem store: se ainda não existirem, lista vazia. */
  function lerLancamentos() {
    return new Promise(function (resolve) {
      if (typeof indexedDB === 'undefined') return resolve([]);
      var req;
      try { req = indexedDB.open(DB_NOME); } catch (e) { return resolve([]); }
      req.onupgradeneeded = function () { /* banco novo/vazio: não cria nada */ };
      req.onerror = function () { resolve([]); };
      req.onsuccess = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) { db.close(); return resolve([]); }
        var get = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).getAll();
        get.onsuccess = function () { db.close(); resolve(get.result || []); };
        get.onerror = function () { db.close(); resolve([]); };
      };
    });
  }

  var painel = document.getElementById('tab-voltou');
  if (!painel) return;
  var tbody = document.getElementById('tbody-voltou');
  var resumo = document.getElementById('voltou-resumo');
  var feedback = document.getElementById('voltou-feedback');
  var lancamentosCache = [];

  function rotuloSituacao(linha) {
    if (linha.situacao === 'entregue') return 'Entregue depois' + (linha.resolvidoEm ? ' (' + linha.resolvidoEm.split('-').reverse().join('/') + ')' : '');
    if (linha.situacao === 'devolvido') return 'Devolvido ao estoque' + (linha.resolvidoEm ? ' (' + linha.resolvidoEm.split('-').reverse().join('/') + ')' : '');
    if (linha.situacao === 'pendente') {
      var dias = diasPendente(linha, hojeLocal());
      return 'Pendente' + (dias > 0 ? ' há ' + dias + (dias === 1 ? ' dia' : ' dias') : '');
    }
    return '—';
  }

  function renderizar() {
    var registros = lerRegistros();
    var linhas = selecionar(lancamentosCache, registros, hojeLocal());
    tbody.innerHTML = linhas.map(function (l) {
      var acoes = '<button type="button" data-voltou-salvar="' + escapar(l.id) + '">Salvar observação</button>';
      if (l.situacao === 'pendente') {
        acoes += ' <button type="button" data-voltou-acao="entregue" data-id="' + escapar(l.id) + '">Entregue</button>' +
          ' <button type="button" data-voltou-acao="devolvido" data-id="' + escapar(l.id) + '">Devolvido ao estoque</button>';
      } else if (l.situacao === 'entregue' || l.situacao === 'devolvido') {
        acoes += ' <button type="button" data-voltou-acao="pendente" data-id="' + escapar(l.id) + '">Reabrir</button>';
      }
      var quando = l.dataLancamento && l.dataLancamento !== hojeLocal()
        ? ' <small>(' + escapar(l.dataLancamento.split('-').reverse().join('/')) + ')</small>' : '';
      return '<tr><td>' + escapar(l.pedido) + quando + '</td><td>' + escapar(l.cliente) + '</td><td>' +
        escapar(l.motorista) + (l.turno ? ' · ' + escapar(l.turno) : '') + '</td>' +
        '<td><input type="text" data-voltou-obs="' + escapar(l.id) + '" value="' + escapar(l.observacao) +
        '" placeholder="Por que não foi entregue?" aria-label="Observação: por que não foi entregue" style="width:100%;min-width:180px;" /></td>' +
        '<td>' + escapar(rotuloSituacao(l)) + '</td><td class="no-print">' + acoes + '</td></tr>';
    }).join('') || '<tr><td colspan="6">Nenhum lançamento de hoje ainda. Lance no romaneio e volte aqui — a lista abre com o que já foi lançado.</td></tr>';
    var pendentes = Object.keys(registros).filter(function (id) { return registros[id].situacao === 'pendente'; }).length;
    resumo.textContent = 'Pendências: ' + pendentes;
  }

  /* Selo visual na aba do romaneio (tab-cadastro): só acrescenta um
     span no-print na coluna de status da linha pendente. Não altera
     campos, fluxo nem impressão (a impressão usa outra tabela e a
     coluna de status já é no-print). */
  var marcando = false;
  function marcarPendenciasRomaneio() {
    if (marcando) return;
    marcando = true;
    try {
      var registros = lerRegistros();
      document.querySelectorAll('#tbody-cadastro tr[id^="row-"]').forEach(function (tr) {
        var id = tr.id.slice(4);
        var pendente = registros[id] && registros[id].situacao === 'pendente';
        var selo = tr.querySelector('[data-voltou-selo]');
        if (pendente && !selo) {
          var celulas = tr.querySelectorAll('td');
          var celulaStatus = celulas[celulas.length - 2];
          if (!celulaStatus) return;
          selo = document.createElement('div');
          selo.className = 'no-print';
          selo.setAttribute('data-voltou-selo', id);
          selo.title = registros[id].observacao || '';
          selo.style.cssText = 'margin-top:4px;font-size:0.75rem;font-weight:700;color:#b45309;';
          selo.textContent = SELO_TEXTO;
          celulaStatus.appendChild(selo);
        } else if (!pendente && selo) {
          selo.remove();
        }
      });
    } finally {
      marcando = false;
    }
  }

  function atualizar() {
    return lerLancamentos().then(function (lista) {
      lancamentosCache = lista;
      var sinc = sincronizarComRomaneio(lerRegistros(), lista, hojeLocal());
      if (sinc.mudou) gravarRegistros(sinc.registros);
      renderizar();
      marcarPendenciasRomaneio();
    });
  }

  tbody.addEventListener('click', function (ev) {
    var salvar = ev.target.closest('[data-voltou-salvar]');
    if (salvar) {
      var id = salvar.dataset.voltouSalvar;
      var campo = tbody.querySelector('[data-voltou-obs="' + id + '"]');
      var texto = campo ? campo.value : '';
      if (validarObservacao(texto).length) {
        feedback.textContent = 'Escreva a observação: por que não foi entregue?';
        if (campo) campo.focus();
        return;
      }
      var lancamento = lancamentosCache.filter(function (l) { return String(l.id) === id; })[0];
      var registros = lerRegistros();
      if (!lancamento && registros[id]) {
        lancamento = {
          id: id, pedido: registros[id].pedido, cliente: registros[id].cliente,
          motorista: registros[id].motorista, turno: registros[id].turno, data: registros[id].dataLancamento
        };
      }
      if (!lancamento) { feedback.textContent = 'Lançamento não encontrado. Clique em Atualizar lista.'; return; }
      gravarRegistros(salvarObservacao(registros, lancamento, texto, hojeLocal()));
      feedback.textContent = 'Observação salva como pendência (não sai na impressão).';
      renderizar();
      marcarPendenciasRomaneio();
      return;
    }
    var btn = ev.target.closest('[data-voltou-acao]');
    if (!btn) return;
    gravarRegistros(resolver(lerRegistros(), btn.dataset.id, btn.dataset.voltouAcao, hojeLocal()));
    feedback.textContent = '';
    renderizar();
    marcarPendenciasRomaneio();
  });

  tbody.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter') return;
    var campo = ev.target.closest('[data-voltou-obs]');
    if (!campo) return;
    ev.preventDefault();
    var btn = tbody.querySelector('[data-voltou-salvar="' + campo.dataset.voltouObs + '"]');
    if (btn) btn.click();
  });

  var btnAtualizar = document.getElementById('btn-voltou-atualizar');
  if (btnAtualizar) btnAtualizar.addEventListener('click', atualizar);

  /* Ao abrir a aba, relê os lançamentos (inclui o que acabou de
     ser lançado/sincronizado). Só escuta o clique, sem alterar o
     comportamento atual das abas. */
  var btnAba = document.querySelector('.tab-btn[data-tab="tab-voltou"]');
  if (btnAba) btnAba.addEventListener('click', atualizar);
  var btnRomaneio = document.querySelector('.tab-btn[data-tab="tab-cadastro"]');
  if (btnRomaneio) btnRomaneio.addEventListener('click', atualizar);

  /* A lista do romaneio é redesenhada pelo código atual a cada
     mudança; observa e reaplica só o selo, sem tocar no fluxo. */
  var tbodyCadastro = document.getElementById('tbody-cadastro');
  if (tbodyCadastro && typeof MutationObserver !== 'undefined') {
    new MutationObserver(function () {
      if (!marcando) atualizar();
    }).observe(tbodyCadastro, { childList: true });
  }

  atualizar();
})();

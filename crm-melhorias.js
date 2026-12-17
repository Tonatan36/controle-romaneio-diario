/* CRM — melhorias inspiradas em CRMs open source (EspoCRM/Twenty/Frappe):
   funil Kanban resumido, follow-up de 2 dias, temperatura, resumo do dia,
   busca rápida e mensagem pronta SOMENTE quando o vendedor pede.
   Este arquivo só lê os dados do CRM já carregados na tela.
   Não toca no romaneio, não envia nada automaticamente. */
(function () {
  'use strict';

  var ETAPAS = ['QUALIFICACAO', 'PROPOSTA', 'NEGOCIACAO', 'FECHAMENTO', 'PERDIDO'];
  var ROTULOS = {
    QUALIFICACAO: 'Qualificação', PROPOSTA: 'Proposta',
    NEGOCIACAO: 'Negociação', FECHAMENTO: 'Fechamento', PERDIDO: 'Perdido'
  };
  var ABERTAS = ['QUALIFICACAO', 'PROPOSTA', 'NEGOCIACAO'];

  function normalizar(texto) {
    return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  }
  function diasAberto(item, hojeIso) {
    if (!item || !item.data) return 0;
    var ms = new Date(hojeIso + 'T12:00:00').getTime() - new Date(item.data + 'T12:00:00').getTime();
    return Math.max(0, Math.floor(ms / 86400000));
  }
  function temperatura(item, hojeIso) {
    var manual = normalizar(item && item.temperatura);
    if (['QUENTE', 'MORNO', 'FRIO'].indexOf(manual) >= 0 && ABERTAS.indexOf(item.etapa_kanban) < 0) return manual;
    var dias = diasAberto(item, hojeIso);
    var valor = Number((item && item.valor) || 0);
    if (dias >= 15) return 'FRIO';
    if ((dias <= 3 && valor >= 500) || (dias <= 7 && valor >= 2000)) return 'QUENTE';
    return manual && ['QUENTE', 'MORNO', 'FRIO'].indexOf(manual) >= 0 ? manual : 'MORNO';
  }
  function funil(itens) {
    var saida = {};
    ETAPAS.forEach(function (e) { saida[e] = { qtd: 0, valor: 0 }; });
    (itens || []).forEach(function (i) {
      var e = ETAPAS.indexOf(i.etapa_kanban) >= 0 ? i.etapa_kanban : 'QUALIFICACAO';
      saida[e].qtd += 1;
      saida[e].valor += Number(i.valor || 0);
    });
    return saida;
  }
  function followups(itens, hojeIso, diasLimite) {
    var limite = diasLimite == null ? 2 : diasLimite;
    return (itens || [])
      .filter(function (i) { return ABERTAS.indexOf(i.etapa_kanban) >= 0 && diasAberto(i, hojeIso) >= limite; })
      .map(function (i) {
        return Object.assign({}, i, { diasParado: diasAberto(i, hojeIso), temperaturaCalc: temperatura(i, hojeIso) });
      })
      .sort(function (a, b) { return b.diasParado - a.diasParado || Number(b.valor || 0) - Number(a.valor || 0); });
  }
  function resumoDia(itens, hojeIso) {
    var fechados = (itens || []).filter(function (i) { return i.etapa_kanban === 'FECHAMENTO' && i.data === hojeIso; });
    var perdidos = (itens || []).filter(function (i) { return i.etapa_kanban === 'PERDIDO' && i.data === hojeIso; });
    var abertos = (itens || []).filter(function (i) { return ABERTAS.indexOf(i.etapa_kanban) >= 0; });
    return {
      fechadosQtd: fechados.length,
      fechadosValor: fechados.reduce(function (a, i) { return a + Number(i.valor || 0); }, 0),
      perdidosQtd: perdidos.length,
      abertosQtd: abertos.length,
      abertosValor: abertos.reduce(function (a, i) { return a + Number(i.valor || 0); }, 0),
      followupQtd: followups(itens, hojeIso, 2).length
    };
  }
  function buscaRapida(itens, termo) {
    var t = normalizar(termo);
    if (!t) return (itens || []).slice();
    var digitos = t.replace(/\D/g, '');
    return (itens || []).filter(function (i) {
      var campos = [i.cliente, i.categoria, i.observacao, i.vendedor, i.etapa_kanban, i.codigo_cliente]
        .map(normalizar).join(' ');
      if (campos.indexOf(t) >= 0) return true;
      return digitos.length >= 4 && String(i.telefone || '').replace(/\D/g, '').indexOf(digitos) >= 0;
    });
  }
  /* Mensagem pronta: só é gerada quando o vendedor clica. Nunca é enviada
     automaticamente e não fala de preço/estoque além do valor já registrado
     no próprio negócio do CRM. */
  function mensagemPronta(item, vendedor) {
    var nome = String((item && item.cliente) || '').trim() || 'tudo bem';
    return 'Olá ' + nome + ', tudo bem? Aqui é ' + (vendedor || 'Ewerton') +
      '. Passando para saber se você conseguiu ver o orçamento que te passei. ' +
      'Se quiser, ajusto qualquer item para você. É só me chamar por aqui!';
  }

  var api = {
    ETAPAS: ETAPAS, ROTULOS: ROTULOS, normalizar: normalizar, diasAberto: diasAberto,
    temperatura: temperatura, funil: funil, followups: followups,
    resumoDia: resumoDia, buscaRapida: buscaRapida, mensagemPronta: mensagemPronta
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof document === 'undefined') return;

  function hojeIso() {
    if (typeof obterDataHojeLocal === 'function') return obterDataHojeLocal();
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function moeda(v) {
    return typeof formatarMoeda === 'function' ? formatarMoeda(v)
      : 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
  }
  function esc(s) {
    return typeof escaparHTML === 'function' ? escaparHTML(s)
      : String(s || '').replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
  }
  function dadosCrm() {
    try { return Array.isArray(vendasCrmCache) ? vendasCrmCache : []; } catch (e) { return []; }
  }

  var assinatura = '';
  function renderizar() {
    var alvo = document.getElementById('crm-view-visao-geral');
    if (!alvo) return;
    var itens = dadosCrm();
    var hoje = hojeIso();
    var buscaEl = document.getElementById('crm-melhorias-busca');
    var termo = buscaEl ? buscaEl.value : '';
    var sig = itens.length + '|' + itens.reduce(function (a, i) { return a + Number(i.id || 0) + Number(i.valor || 0); }, 0) + '|' + termo + '|' + hoje;
    var painel = document.getElementById('crm-melhorias-painel');
    if (painel && sig === assinatura) return;
    assinatura = sig;

    if (!painel) {
      painel = document.createElement('section');
      painel.id = 'crm-melhorias-painel';
      painel.className = 'crm-panel-card crm-melhorias';
      alvo.insertBefore(painel, alvo.firstChild);
      var style = document.createElement('style');
      style.textContent =
        '.crm-melhorias{margin-bottom:14px}' +
        '.crm-melhorias-funil{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}' +
        '.crm-melhorias-etapa{border:1px solid #e3dacb;border-radius:12px;padding:8px 12px;background:#fffdf8;cursor:pointer;text-align:left}' +
        '.crm-melhorias-etapa strong{display:block;font-size:.95rem}' +
        '.crm-melhorias-linha{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid #eee5d5;flex-wrap:wrap}' +
        '.crm-melhorias-temp{font-size:.72rem;font-weight:800;border-radius:999px;padding:2px 8px;background:#fef3c7}' +
        '.crm-melhorias-msg{width:100%;margin-top:6px;padding:8px;border:1px dashed #d6c9ae;border-radius:10px;background:#fffdf8;white-space:pre-wrap}';
      document.head.appendChild(style);
    }

    var f = funil(itens);
    var r = resumoDia(itens, hoje);
    var lista = buscaRapida(followups(itens, hoje, 2), termo).slice(0, 15);
    var temps = { QUENTE: 0, MORNO: 0, FRIO: 0 };
    itens.filter(function (i) { return ABERTAS.indexOf(i.etapa_kanban) >= 0; })
      .forEach(function (i) { temps[temperatura(i, hoje)] += 1; });

    painel.innerHTML =
      '<h3 style="margin:0;font-size:1rem;">🧭 Funil e follow-up (2 dias)</h3>' +
      '<p style="margin:6px 0;color:#57534e;font-size:.85rem;">Resumo de hoje: <strong>' + r.fechadosQtd +
      ' fechado(s) • ' + moeda(r.fechadosValor) + '</strong> · ' + r.abertosQtd + ' aberto(s) • ' +
      moeda(r.abertosValor) + ' · ' + r.followupQtd + ' para retornar · ' + r.perdidosQtd + ' perdido(s) hoje<br>' +
      'Temperatura dos abertos: 🔥 ' + temps.QUENTE + ' quente · 🌤️ ' + temps.MORNO + ' morno · ❄️ ' + temps.FRIO + ' frio</p>' +
      '<div class="crm-melhorias-funil">' + ETAPAS.map(function (e) {
        return '<button type="button" class="crm-melhorias-etapa" data-etapa="' + e + '">' +
          esc(ROTULOS[e]) + '<strong>' + f[e].qtd + ' • ' + moeda(f[e].valor) + '</strong></button>';
      }).join('') + '</div>' +
      '<input id="crm-melhorias-busca" type="search" placeholder="Busca rápida: cliente, telefone ou produto..." ' +
      'value="' + esc(termo) + '" style="width:100%;padding:10px;border:1px solid #e3dacb;border-radius:10px;">' +
      '<div>' + (lista.length ? lista.map(function (i, idx) {
        return '<div class="crm-melhorias-linha"><span><strong>' + esc(i.cliente || '-') + '</strong> · ' +
          esc(ROTULOS[i.etapa_kanban] || i.etapa_kanban || '') + ' · ' + i.diasParado + 'd parado · ' +
          moeda(i.valor) + ' <span class="crm-melhorias-temp">' + esc(i.temperaturaCalc) + '</span></span>' +
          '<button type="button" class="kcard-btn" data-msg="' + idx + '">💬 Mensagem pronta</button>' +
          '<div class="crm-melhorias-msg" id="crm-melhorias-msg-' + idx + '" style="display:none;"></div></div>';
      }).join('') : '<p style="color:#78716c;">Nenhum orçamento aberto há 2 dias ou mais. 👏</p>') + '</div>';

    painel.querySelectorAll('[data-etapa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (typeof ativarViewCRM === 'function') ativarViewCRM('negocios');
      });
    });
    var novoBusca = document.getElementById('crm-melhorias-busca');
    if (novoBusca) {
      novoBusca.addEventListener('input', function () { assinatura = ''; renderizar(); });
      if (termo) { novoBusca.focus(); novoBusca.setSelectionRange(termo.length, termo.length); }
    }
    painel.querySelectorAll('[data-msg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var item = lista[Number(btn.getAttribute('data-msg'))];
        var box = document.getElementById('crm-melhorias-msg-' + btn.getAttribute('data-msg'));
        var vendedor = 'Ewerton';
        try { vendedor = vendedorAtivo || vendedor; } catch (e) { /* mantém padrão */ }
        box.textContent = mensagemPronta(item, vendedor);
        box.style.display = 'block';
        if (navigator.clipboard) navigator.clipboard.writeText(box.textContent).catch(function () {});
        if (typeof mostrarToastCrm === 'function') mostrarToastCrm('Mensagem pronta copiada. Confira antes de enviar.', 'info');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', renderizar);
  setInterval(function () {
    var ws = document.getElementById('crm-workspace');
    if (ws && ws.offsetParent !== null) renderizar();
  }, 3000);
})();

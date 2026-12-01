/**
 * Finanças TH & TK — Controlador Principal do PWA
 * 5 abas (Início, Planilha, Faturas, Metas, Educação) + Modal Lançamento Híbrido + Sync Bidirecional
 */
(() => {
  const K = window.APP_CONFIG.STORAGE_KEYS;
  const MONTHS = window.APP_CONFIG.MONTHS;
  const MONTHS_FULL = window.APP_CONFIG.MONTHS_FULL;

  const state = {
    data: null,
    activeTab: 'dashboard',
    sheetSubTab: 'cartoes', // 'entradas' | 'fixas' | 'cartoes' | 'history'
    billsFilter: 'all',     // 'all' | 'pending' | 'paid'
    selectedYear: '2026',
    selectedMonthIdx: 10,   // Detectado automaticamente ao carregar dados
    txMode: 'add',          // 'add' | 'set'
    txSearch: '',
    syncing: false,
    deferredInstallPrompt: null,
    pinBuffer: ''
  };

  /* ========================================================================
   * INICIALIZAÇÃO
   * ======================================================================== */
  async function init() {
    applySavedTheme();
    applySavedPrivacy();
    populateMonthSelects();
    setupGlobalEvents();
    registerServiceWorker();
    checkPinLock();

    // Carrega cache/demo imediatamente para abertura instantânea (0ms perceived latency)
    const mode = window.FinanceAPI.getMode();
    if (mode === 'live') {
      const cached = window.FinanceAPI.getCachedSnapshot();
      state.data = cached || window.SEED_DATA;
    } else {
      if (!window.FinanceAPI.getUser()) window.FinanceAPI.enterDemoMode('TH');
      state.data = await window.FinanceAPI.fetchSnapshot();
    }

    // Seleciona o último mês ativo de 2026 automaticamente
    if (state.data?.years?.[state.selectedYear]) {
      state.selectedMonthIdx = window.FinanceAnalytics.detectLatestActiveMonth(state.data.years[state.selectedYear]);
    }
    syncHeaderControls();
    render();

    // Se estiver conectado ao Google Sheets, sincroniza em segundo plano
    if (mode === 'live') {
      await syncNow(true);
    }

    // Re-sincroniza automaticamente ao voltar para o app (pega edições feitas no Google Sheets!)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && window.FinanceAPI.getMode() === 'live') {
        syncNow(true);
      }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      document.getElementById('install-pwa-wrap')?.classList.remove('hidden');
    });
  }

  /* ========================================================================
   * SINCRONIZAÇÃO BIDIRECIONAL
   * ======================================================================== */
  async function syncNow(silent = false) {
    if (state.syncing) return;
    if (window.FinanceAPI.getMode() !== 'live') {
      if (!silent) {
        openSettingsModal();
        toast('Conecte a URL do Apps Script para sincronizar com sua planilha real.', 'info');
      }
      return;
    }
    state.syncing = true;
    updateSyncBadge();
    try {
      const fresh = await window.FinanceAPI.fetchSnapshot();
      state.data = fresh;
      render();
      if (!silent) toast('Planilha sincronizada com sucesso!', 'success');
    } catch (err) {
      if (err.code === 'UNAUTHORIZED') {
        toast('Sessão expirada. Faça login novamente com código por e-mail.', 'error');
        openSettingsModal();
      } else if (!silent) {
        toast('Erro ao sincronizar: ' + err.message, 'error');
      }
    } finally {
      state.syncing = false;
      updateSyncBadge();
    }
  }

  function updateSyncBadge() {
    const pill = document.getElementById('btn-sync');
    const lbl = document.getElementById('sync-label');
    if (!pill || !lbl) return;
    const mode = window.FinanceAPI.getMode();
    pill.classList.remove('live', 'syncing');

    if (state.syncing) {
      pill.classList.add('syncing');
      lbl.textContent = 'Sincronizando...';
    } else if (mode === 'live') {
      pill.classList.add('live');
      lbl.textContent = 'Sheets Ao Vivo';
    } else {
      lbl.textContent = 'Prévia Local';
    }

    const user = window.FinanceAPI.getUser();
    const avatar = document.getElementById('user-avatar');
    const shortName = document.getElementById('user-short-name');
    if (avatar && shortName) {
      avatar.textContent = user?.role || 'TH';
      shortName.textContent = mode === 'live' ? (user?.role || 'Conectado') : 'Conectar';
    }
  }

  /* ========================================================================
   * RENDERIZAÇÃO PRINCIPAL POR ABA
   * ======================================================================== */
  function render() {
    updateSyncBadge();
    const container = document.getElementById('app-content');
    if (!container || !state.data) return;

    const yearObj = state.data.years[state.selectedYear];
    const period = window.FinanceAnalytics.computePeriod(yearObj, state.selectedMonthIdx);
    const prevPeriod = state.selectedMonthIdx > 0
      ? window.FinanceAnalytics.computePeriod(yearObj, state.selectedMonthIdx - 1)
      : null;
    const yearSummary = window.FinanceAnalytics.computePeriod(yearObj, -1);
    const series = window.FinanceAnalytics.computeMonthlySeries(yearObj);
    const goals = { ...window.APP_CONFIG.DEFAULT_GOALS, ...(state.data.goals || {}) };

    let html = '';

    // Banner discreto no Modo Prévia Local
    if (window.FinanceAPI.getMode() !== 'live') {
      html += `
        <div class="demo-banner">
          <div>
            <strong>🧪 Modo Prévia (dados fictícios de exemplo):</strong>
            seus números reais da planilha só são carregados após conectar a URL do Apps Script e entrar com o código enviado ao seu e-mail autorizado.
          </div>
          <button class="btn btn-primary btn-sm" id="btn-banner-connect">Conectar Minha Planilha</button>
        </div>
      `;
    }

    if (state.activeTab === 'dashboard') {
      html += renderDashboard(period, prevPeriod, yearSummary, series, goals);
    } else if (state.activeTab === 'sheet') {
      html += renderSheetTab(period, goals);
    } else if (state.activeTab === 'bills') {
      html += renderBillsTab();
    } else if (state.activeTab === 'goals') {
      html += renderGoalsTab(period, goals);
    } else if (state.activeTab === 'education') {
      html += window.FinanceEducation.render(period, yearSummary);
    }

    container.innerHTML = html;
    bindDynamicEvents(period, yearSummary, goals);
  }

  /* ========================================================================
   * ABA 1: VISÃO GERAL (DASHBOARD)
   * ======================================================================== */
  function renderDashboard(period, prevPeriod, yearSummary, series, goals) {
    const periodLabel = state.selectedMonthIdx === -1
      ? `Ano Completo ${state.selectedYear}`
      : `${MONTHS_FULL[state.selectedMonthIdx]} de ${state.selectedYear}`;

    const health = window.FinanceAnalytics.evaluateHealth(
      period,
      prevPeriod,
      state.data.vencFaturas,
      goals
    );

    const isNegative = period.saldo < 0;
    const top5 = period.allExpenses.slice(0, 5);
    const maxTop = top5[0]?.current || 1;

    const donutSegments = [
      { label: 'Despesas Fixas', value: period.fixasTotal, color: '#6366f1' },
      { label: 'Cartões de Crédito', value: period.cartoesTotal, color: '#f43f5e' },
      { label: 'Sobra Livre', value: Math.max(0, period.saldo), color: '#10b981' }
    ];

    return `
      <!-- Hero Saldo + Saúde Financeira -->
      <section class="hero-grid">
        <div class="card hero-balance ${isNegative ? 'negative' : ''}">
          <div class="hero-top">
            <div>
              <div class="hero-eyebrow">Saldo Livre • ${periodLabel}</div>
              <div class="hero-amount privacy-blur">${window.FMT.brl(period.saldo)}</div>
              <div class="small" style="color:rgba(248,250,252,0.78);">
                Baseado em <strong>Entradas sem Benefícios</strong> menos Despesa Total (fórmula da planilha)
              </div>
            </div>
            <span class="badge ${isNegative ? 'badge-danger' : 'badge-success'}" style="background:${isNegative ? 'rgba(239,68,68,0.28)' : 'rgba(16,185,129,0.28)'};color:#fff;">
              ${isNegative ? '🔴 No Vermelho' : '🟢 No Azul'}
            </span>
          </div>

          <div class="hero-sub-row">
            <div class="hero-stat">
              <span>Entradas Livres</span>
              <strong class="privacy-blur" style="color:#34d399;">${window.FMT.brl(period.entradaLivre)}</strong>
            </div>
            <div class="hero-stat">
              <span>Despesa Total</span>
              <strong class="privacy-blur" style="color:#fda4af;">${window.FMT.brl(period.despesaTotal)}</strong>
            </div>
            <div class="hero-stat">
              <span>Comprometimento</span>
              <strong>${window.FMT.pct(period.pctComprometido)}</strong>
            </div>
          </div>

          <div class="benefit-pill">
            <span>🎟️ Benefícios (VR/VA separados):</span>
            <strong class="privacy-blur">${window.FMT.brl(period.beneficiosTotal)}</strong>
            <span style="opacity:0.75;">(Bruto total: ${window.FMT.brl(period.entradaBruta)})</span>
          </div>
        </div>

        <div class="card health-card">
          <div class="card-title-row" style="margin-bottom:4px;">
            <h3>🚦 Semáforo Financeiro</h3>
            <span class="badge badge-${health.status}">${health.label}</span>
          </div>
          <div class="health-top">
            ${window.FinanceCharts.renderScoreGauge(health.score, health.status)}
            <div>
              <p class="small" style="margin:0 0 8px;">${health.summary}</p>
              <button class="btn btn-soft btn-sm" data-goto-tab="education">Ver Plano de Ação →</button>
            </div>
          </div>
          <div class="progress-track" title="Proporção de renda comprometida">
            <div class="progress-fill ${period.pctComprometido > 100 ? 'danger' : period.pctComprometido > 85 ? 'warning' : 'success'}"
                 style="width:${Math.min(100, Math.round(period.pctComprometido))}%"></div>
          </div>
          <div class="small muted" style="display:flex;justify-content:space-between;">
            <span>0% renda</span>
            <span>Comprometido: <strong>${window.FMT.pct(period.pctComprometido)}</strong></span>
            <span>100%</span>
          </div>
        </div>
      </section>

      <!-- 4 KPIs Essenciais -->
      <section class="grid-4">
        <div class="kpi-card">
          <div class="kpi-head"><span>💳 Cartões de Crédito</span><span class="badge ${period.pctCartaoRenda > 35 ? 'badge-danger' : 'badge-success'}">${window.FMT.pct(period.pctCartaoRenda)}</span></div>
          <div class="kpi-val privacy-blur">${window.FMT.brl(period.cartoesTotal)}</div>
          <div class="kpi-foot">Meta saudável: ≤ 30% da renda livre</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-head"><span>🏠 Despesas Fixas</span><span class="badge badge-primary">${window.FMT.pct(period.pctFixasRenda)}</span></div>
          <div class="kpi-val privacy-blur">${window.FMT.brl(period.fixasTotal)}</div>
          <div class="kpi-foot">Custo fixo da casa: <strong class="privacy-blur">${window.FMT.brl(period.custoFixoCasa)}</strong></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-head"><span>👥 Renda TH vs TK</span><span class="badge badge-info">${Math.round(period.shareTH)}% / ${Math.round(period.shareTK)}%</span></div>
          <div class="kpi-val privacy-blur" style="font-size:1.05rem;">TH ${window.FMT.brlShort(period.totalTH)} • TK ${window.FMT.brlShort(period.totalTK)}</div>
          <div class="kpi-foot">Aluguel + Extras: <strong class="privacy-blur">${window.FMT.brl(period.aluguelNI + period.extrasEntrada)}</strong></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-head"><span>🏢 Imóvel N.I (Líq.)</span><span class="badge ${period.balancoImovel >= 0 ? 'badge-success' : 'badge-warning'}">${period.balancoImovel >= 0 ? 'Superávit' : 'Complemento'}</span></div>
          <div class="kpi-val privacy-blur ${period.balancoImovel >= 0 ? 'text-success' : 'text-warning'}">${window.FMT.brl(period.balancoImovel)}</div>
          <div class="kpi-foot">Aluguel ${window.FMT.brlShort(period.aluguelNI)} − Custos ${window.FMT.brlShort(period.custoImovelAlugado)}</div>
        </div>
      </section>

      <!-- Alertas Acionáveis -->
      <section class="card">
        <div class="card-title-row">
          <h3>🔔 Sinais &amp; Alertas do Período</h3>
          <span class="muted small">${health.alerts.length} sinalização(ões)</span>
        </div>
        <div class="alerts-list">
          ${health.alerts.map(a => {
            const ico = a.level === 'danger' ? '🚨' : a.level === 'warning' ? '⚠️' : a.level === 'success' ? '✅' : 'ℹ️';
            return `
              <div class="alert-item ${a.level}">
                <span class="alert-icon">${ico}</span>
                <div class="alert-body">
                  <strong>${a.title}</strong>
                  <p>${a.text}</p>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Gráfico 12 Meses -->
      <section class="card">
        <div class="card-title-row" style="flex-wrap:wrap;">
          <div>
            <h3>📈 Evolução Mensal (${state.selectedYear})</h3>
            <span class="muted small">Toque em qualquer mês no gráfico para abrir os detalhes</span>
          </div>
          <div class="chart-legend">
            <span><i class="legend-dot" style="background:#10b981;"></i>Entradas Livres</span>
            <span><i class="legend-dot" style="background:#f43f5e;"></i>Despesas</span>
          </div>
        </div>
        ${window.FinanceCharts.renderMonthlyBarChart(series, state.selectedMonthIdx)}
      </section>

      <!-- Distribuição + Top 5 Gastos -->
      <section class="grid-2">
        <div class="card">
          <div class="card-title-row">
            <h3>🍩 Para onde foi o dinheiro</h3>
            <span class="muted small">${periodLabel}</span>
          </div>
          <div class="donut-layout">
            ${window.FinanceCharts.renderDonutChart(
              donutSegments,
              window.FMT.brlShort(period.despesaTotal),
              'DESPESAS'
            )}
            <div class="donut-legend-list">
              ${donutSegments.map(seg => `
                <div class="donut-leg-row">
                  <span><i class="legend-dot" style="background:${seg.color};"></i>${seg.label}</span>
                  <strong class="privacy-blur">${window.FMT.brl(seg.value)}</strong>
                </div>
              `).join('')}
              <hr style="border:none;border-top:1px solid var(--border);margin:2px 0;" />
              <div class="donut-leg-row small muted">
                <span>Acumulado ${state.selectedYear}</span>
                <strong class="privacy-blur ${yearSummary.saldo >= 0 ? 'text-success' : 'text-danger'}">${window.FMT.brl(yearSummary.saldo)}</strong>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title-row">
            <h3>🔥 Top 5 Maiores Gastos</h3>
            <button class="btn btn-outline btn-sm" data-goto-tab="sheet">Ver todos</button>
          </div>
          ${top5.length === 0 ? '<div class="empty-state">Nenhum gasto registrado neste período.</div>' : `
            <div class="top-exp-list">
              ${top5.map(item => {
                const width = Math.max(6, Math.round((item.current / maxTop) * 100));
                const diffMed = item.median > 0 && state.selectedMonthIdx !== -1
                  ? ((item.current - item.median) / item.median) * 100
                  : null;
                const diffBadge = diffMed !== null && Math.abs(diffMed) >= 8
                  ? `<span class="badge ${diffMed > 0 ? 'badge-warning' : 'badge-success'}">${diffMed > 0 ? '+' : ''}${Math.round(diffMed)}% vs média</span>`
                  : '';
                return `
                  <div class="top-exp-row">
                    <div class="top-exp-head">
                      <span><strong>${window.FMT.escapeHtml(item.label)}</strong> ${diffBadge}</span>
                      <strong class="privacy-blur">${window.FMT.brl(item.current)}</strong>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill ${item.group === 'cartoes' ? 'danger' : ''}" style="width:${width}%"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </section>
    `;
  }

  /* ========================================================================
   * ABA 2: PLANILHA & LANÇAMENTOS (ESPELHO EDITÁVEL + HISTÓRICO)
   * ======================================================================== */
  function renderSheetTab(period, goals) {
    const isYearView = state.selectedMonthIdx === -1;
    const monthText = isYearView ? `Total ${state.selectedYear}` : `${MONTHS_FULL[state.selectedMonthIdx]}/${state.selectedYear}`;

    let bodyHtml = '';
    if (state.sheetSubTab === 'history') {
      const allTx = state.data.transactions || [];
      const q = state.txSearch.trim().toLowerCase();
      const filtered = allTx.filter(t => {
        if (!q) return true;
        return (
          (t.category || '').toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          (t.role || '').toLowerCase().includes(q) ||
          (t.monthLabel || '').toLowerCase().includes(q)
        );
      });

      bodyHtml = `
        <div class="field-group">
          <input type="text" id="tx-search-input" value="${window.FMT.escapeHtml(state.txSearch)}" placeholder="🔍 Buscar por categoria, descrição, TH ou TK..." />
        </div>
        ${filtered.length === 0 ? `
          <div class="card empty-state">
            <p>Nenhum lançamento encontrado no histórico.</p>
            <button class="btn btn-primary btn-sm" id="btn-empty-add">＋ Fazer primeiro lançamento</button>
          </div>
        ` : `
          <div class="cat-list">
            ${filtered.map(tx => {
              const isInc = tx.group === 'entradas';
              const roleCls = (tx.role || 'TH').toLowerCase() === 'tk' ? 'tk' : 'th';
              return `
                <div class="tx-item">
                  <div class="tx-left">
                    <div class="tx-badge-role ${roleCls}">${window.FMT.escapeHtml(tx.role || 'TH')}</div>
                    <div class="tx-details">
                      <div class="tx-title">${window.FMT.escapeHtml(tx.category)} <span class="badge badge-neutral">${tx.monthLabel}/${tx.year}</span></div>
                      <div class="tx-sub">${window.FMT.escapeHtml(tx.description || 'Sem descrição')} • ${window.FMT.dateBr(tx.timestamp)}</div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
                    <div style="text-align:right;">
                      <div class="privacy-blur ${isInc ? 'text-success' : 'text-danger'}" style="font-weight:800;">
                        ${tx.mode === 'add' ? (isInc ? '+' : '−') + ' ' : '='}${window.FMT.brl(tx.amount)}
                      </div>
                      <div class="muted small privacy-blur">Total: ${window.FMT.brl(tx.newTotal)}</div>
                    </div>
                    <button class="icon-btn btn-del-tx" data-tx-id="${window.FMT.escapeHtml(tx.id)}" title="Excluir lançamento">🗑️</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      `;
    } else {
      const list = state.sheetSubTab === 'entradas'
        ? period.entradasList
        : state.sheetSubTab === 'fixas'
          ? period.fixasList
          : period.cartoesList;

      const totalVal = state.sheetSubTab === 'entradas'
        ? period.entradaBruta
        : state.sheetSubTab === 'fixas'
          ? period.fixasTotal
          : period.cartoesTotal;

      const groupLabel = state.sheetSubTab === 'entradas'
        ? 'Entradas'
        : state.sheetSubTab === 'fixas'
          ? 'Despesas Fixas'
          : 'Cartões de Crédito';

      const limits = goals.categoryLimits || {};

      bodyHtml = `
        <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <span class="muted small">${groupLabel} • ${monthText}</span>
            <div style="font-size:1.35rem;font-weight:850;" class="privacy-blur ${state.sheetSubTab === 'entradas' ? 'text-success' : ''}">${window.FMT.brl(totalVal)}</div>
          </div>
          ${isYearView
            ? '<span class="badge badge-info">Selecione um mês específico no topo para editar células</span>'
            : `<button class="btn btn-primary btn-sm" id="btn-add-in-group">＋ Lançar em ${groupLabel}</button>`
          }
        </div>

        <div class="cat-list">
          ${list.map(item => {
            const limit = !isYearView ? Number(limits[item.label] || 0) : 0;
            const limitPct = limit > 0 ? Math.round((item.current / limit) * 100) : 0;
            const limitStatus = limitPct > 100 ? 'danger' : limitPct >= 80 ? 'warning' : 'success';

            return `
              <div class="cat-row-card">
                <div class="cat-info">
                  <div class="cat-name">
                    ${window.FMT.escapeHtml(item.label)}
                    ${item.isBenefit ? '<span class="badge badge-info">Benefício</span>' : ''}
                    ${limit > 0 ? `<span class="badge badge-${limitStatus}">${limitPct}% do teto (${window.FMT.brlShort(limit)})</span>` : ''}
                  </div>
                  <div class="cat-meta">
                    Linha ${item.row} da aba ${state.selectedYear} • Mediana anual: <strong class="privacy-blur">${window.FMT.brl(item.median)}</strong>
                  </div>
                  ${limit > 0 ? `
                    <div class="progress-track" style="max-width:260px;margin-top:4px;">
                      <div class="progress-fill ${limitStatus}" style="width:${Math.min(100, limitPct)}%"></div>
                    </div>
                  ` : ''}
                </div>

                <div class="cat-right">
                  <div class="cat-value privacy-blur">${window.FMT.brl(item.current)}</div>
                  ${!isYearView ? `
                    <button class="btn btn-soft btn-sm btn-quick-add" data-group="${state.sheetSubTab}" data-row="${item.row}" title="Somar valor nesta categoria">＋ Somar</button>
                    <button class="btn btn-outline btn-sm btn-quick-set" data-group="${state.sheetSubTab}" data-row="${item.row}" title="Definir valor exato da célula">✏️</button>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    return `
      <div class="section-header">
        <div>
          <h2>Planilha &amp; Lançamentos</h2>
          <p class="muted">Espelho direto das linhas da planilha — atualiza a célula exata sem mexer nas fórmulas</p>
        </div>
      </div>

      <div class="segment-tabs">
        <button class="segment-btn ${state.sheetSubTab === 'cartoes' ? 'active' : ''}" data-subtab="cartoes">💳 Cartões (${window.FMT.brlShort(period.cartoesTotal)})</button>
        <button class="segment-btn ${state.sheetSubTab === 'fixas' ? 'active' : ''}" data-subtab="fixas">🏠 Fixas (${window.FMT.brlShort(period.fixasTotal)})</button>
        <button class="segment-btn ${state.sheetSubTab === 'entradas' ? 'active' : ''}" data-subtab="entradas">💰 Entradas (${window.FMT.brlShort(period.entradaBruta)})</button>
        <button class="segment-btn ${state.sheetSubTab === 'history' ? 'active' : ''}" data-subtab="history">🕒 Histórico (${(state.data.transactions || []).length})</button>
      </div>

      ${bodyHtml}
    `;
  }

  /* ========================================================================
   * ABA 3: FATURAS & VENCIMENTOS (ESPELHO DA ABA VENC FATURAS)
   * ======================================================================== */
  function renderBillsTab() {
    const vf = state.data.vencFaturas || { year: '2026', month: 'NOV', items: [] };
    const items = (vf.items || []).slice().sort((a, b) => (a.dueDay || 99) - (b.dueDay || 99));

    const totalAll = items.reduce((s, b) => s + Number(b.amount || 0), 0);
    const totalPaid = items.filter(b => b.paid).reduce((s, b) => s + Number(b.amount || 0), 0);
    const totalPending = Math.max(0, totalAll - totalPaid);
    const paidCount = items.filter(b => b.paid).length;
    const pctPaid = items.length ? Math.round((paidCount / items.length) * 100) : 0;

    const today = new Date();
    const todayDay = today.getDate();

    const filtered = items.filter(b => {
      if (state.billsFilter === 'pending') return !b.paid;
      if (state.billsFilter === 'paid') return b.paid;
      return true;
    });

    return `
      <div class="section-header">
        <div>
          <h2>Faturas &amp; Vencimentos</h2>
          <p class="muted">Sincronizado diretamente com a aba <strong>VENC FATURAS</strong> da sua planilha</p>
        </div>
        <div class="period-controls">
          <span class="small muted" style="padding-left:6px;">Ref.:</span>
          <select id="venc-year-sel">
            ${window.APP_CONFIG.YEARS.map(y => `<option value="${y}" ${String(vf.year) === y ? 'selected' : ''}>${y}</option>`).join('')}
          </select>
          <select id="venc-month-sel">
            <option value="AUTOMÁTICO" ${vf.month === 'AUTOMÁTICO' ? 'selected' : ''}>AUTOMÁTICO</option>
            ${MONTHS.map(m => `<option value="${m}" ${vf.month === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="card">
        <div class="grid-4" style="margin-bottom:14px;">
          <div>
            <span class="muted small">Total das Faturas</span>
            <div style="font-size:1.25rem;font-weight:850;" class="privacy-blur">${window.FMT.brl(totalAll)}</div>
          </div>
          <div>
            <span class="muted small">Já Pago (${paidCount}/${items.length})</span>
            <div style="font-size:1.25rem;font-weight:850;" class="text-success privacy-blur">${window.FMT.brl(totalPaid)}</div>
          </div>
          <div>
            <span class="muted small">Falta Pagar</span>
            <div style="font-size:1.25rem;font-weight:850;" class="${totalPending > 0 ? 'text-danger' : 'text-success'} privacy-blur">${window.FMT.brl(totalPending)}</div>
          </div>
          <div>
            <span class="muted small">Progresso</span>
            <div style="font-size:1.25rem;font-weight:850;">${pctPaid}%</div>
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${pctPaid === 100 ? 'success' : 'warning'}" style="width:${pctPaid}%"></div>
        </div>
      </div>

      <div class="segment-tabs">
        <button class="segment-btn ${state.billsFilter === 'all' ? 'active' : ''}" data-bfilter="all">Todas (${items.length})</button>
        <button class="segment-btn ${state.billsFilter === 'pending' ? 'active' : ''}" data-bfilter="pending">Pendentes (${items.length - paidCount})</button>
        <button class="segment-btn ${state.billsFilter === 'paid' ? 'active' : ''}" data-bfilter="paid">Pagas (${paidCount})</button>
      </div>

      <div class="cat-list">
        ${filtered.map(bill => {
          let statusBadge = '<span class="badge badge-success">✅ Paga</span>';
          if (!bill.paid) {
            if (!bill.amount || bill.amount === 0) {
              statusBadge = '<span class="badge badge-neutral">Sem valor</span>';
            } else if (bill.dueDay && bill.dueDay < todayDay) {
              statusBadge = '<span class="badge badge-danger">🔴 Venceu dia ' + bill.dueDay + '</span>';
            } else if (bill.dueDay && bill.dueDay - todayDay <= 3) {
              statusBadge = '<span class="badge badge-warning">⚠️ Vence em breve</span>';
            } else {
              statusBadge = '<span class="badge badge-info">🕒 Pendente</span>';
            }
          }

          return `
            <div class="bill-row ${bill.paid ? 'paid' : ''}">
              <div class="bill-left">
                <input type="checkbox" class="bill-check" data-bill-row="${bill.row}" ${bill.paid ? 'checked' : ''} aria-label="Marcar ${window.FMT.escapeHtml(bill.label)} como paga" />
                <div class="due-chip">
                  <span>Dia</span>
                  <strong>${bill.dueDay ? String(bill.dueDay).padStart(2, '0') : '--'}</strong>
                </div>
                <div>
                  <div style="font-weight:750;font-size:0.95rem;">${window.FMT.escapeHtml(bill.label)}</div>
                  <div>${statusBadge}</div>
                </div>
              </div>
              <div style="text-align:right;">
                <div style="font-weight:850;font-size:1.05rem;" class="privacy-blur">${window.FMT.brl(bill.amount)}</div>
                <div class="muted small">Linha ${bill.row}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  /* ========================================================================
   * ABA 4: METAS & ORÇAMENTO (50/30/20 + TETOS DE CARTÕES + IMÓVEL N.I)
   * ======================================================================== */
  function renderGoalsTab(period, goals) {
    const renda = period.entradaLivre || 0;
    const ideal50 = renda * 0.50;
    const ideal30 = renda * 0.30;
    const ideal20 = renda * 0.20;

    const realFixas = period.fixasTotal;
    const realCartoes = period.cartoesTotal;
    const realPoup = Math.max(0, period.saldo);

    const cardLimit = Number(goals.cardTotalLimit || 3200);
    const cardPctLimit = cardLimit > 0 ? Math.round((realCartoes / cardLimit) * 100) : 0;
    const limits = goals.categoryLimits || {};

    return `
      <div class="section-header">
        <div>
          <h2>Metas &amp; Orçamento Inteligente</h2>
          <p class="muted">Defina tetos compartilhados (sincronizados na aba <strong>METAS_APP</strong> para TH e TK)</p>
        </div>
      </div>

      <!-- Regra 50/30/20 aplicada ao período real -->
      <div class="card">
        <div class="card-title-row">
          <h3>📊 Regra 50 / 30 / 20 nos Seus Números Reais</h3>
          <span class="muted small">Base: Renda Livre ${window.FMT.brl(renda)}</span>
        </div>
        <div class="rule-grid">
          <div class="rule-box">
            <div style="display:flex;justify-content:space-between;">
              <strong>50% Essenciais (Fixas)</strong>
              <span class="badge ${realFixas <= ideal50 ? 'badge-success' : 'badge-warning'}">${window.FMT.pct(period.pctFixasRenda)}</span>
            </div>
            <div class="privacy-blur">Real: <strong>${window.FMT.brl(realFixas)}</strong></div>
            <div class="muted small privacy-blur">Ideal (50%): ${window.FMT.brl(ideal50)}</div>
            <div class="progress-track">
              <div class="progress-fill ${realFixas <= ideal50 ? 'success' : 'warning'}" style="width:${ideal50 > 0 ? Math.min(100, Math.round((realFixas / ideal50) * 100)) : 0}%"></div>
            </div>
          </div>

          <div class="rule-box">
            <div style="display:flex;justify-content:space-between;">
              <strong>30% Cartões / Variáveis</strong>
              <span class="badge ${realCartoes <= ideal30 ? 'badge-success' : 'badge-danger'}">${window.FMT.pct(period.pctCartaoRenda)}</span>
            </div>
            <div class="privacy-blur">Real: <strong>${window.FMT.brl(realCartoes)}</strong></div>
            <div class="muted small privacy-blur">Ideal (30%): ${window.FMT.brl(ideal30)}</div>
            <div class="progress-track">
              <div class="progress-fill ${realCartoes <= ideal30 ? 'success' : 'danger'}" style="width:${ideal30 > 0 ? Math.min(100, Math.round((realCartoes / ideal30) * 100)) : 0}%"></div>
            </div>
          </div>

          <div class="rule-box">
            <div style="display:flex;justify-content:space-between;">
              <strong>20% Reserva &amp; Futuro</strong>
              <span class="badge ${period.saldo >= ideal20 ? 'badge-success' : period.saldo > 0 ? 'badge-warning' : 'badge-danger'}">${window.FMT.pct(period.pctEconomia)}</span>
            </div>
            <div class="privacy-blur">Real: <strong>${window.FMT.brl(period.saldo)}</strong></div>
            <div class="muted small privacy-blur">Ideal (20%): ${window.FMT.brl(ideal20)}</div>
            <div class="progress-track">
              <div class="progress-fill ${realPoup >= ideal20 ? 'success' : 'warning'}" style="width:${ideal20 > 0 ? Math.min(100, Math.round((realPoup / ideal20) * 100)) : 0}%"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Teto Global de Cartões + Imóvel N.I -->
      <div class="grid-2">
        <div class="card">
          <div class="card-title-row">
            <h3>💳 Teto Mensal Global de Cartões</h3>
            <span class="badge ${cardPctLimit > 100 ? 'badge-danger' : cardPctLimit > 80 ? 'badge-warning' : 'badge-success'}">${cardPctLimit}% usado</span>
          </div>
          <p class="small muted">Soma de todos os cartões no mês vs meta combinada pelo casal:</p>
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin:10px 0 6px;">
            <strong style="font-size:1.25rem;" class="privacy-blur">${window.FMT.brl(realCartoes)}</strong>
            <span class="muted small privacy-blur">Teto: ${window.FMT.brl(cardLimit)}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${cardPctLimit > 100 ? 'danger' : cardPctLimit > 80 ? 'warning' : 'success'}" style="width:${Math.min(100, cardPctLimit)}%"></div>
          </div>
          <div class="form-row-2" style="margin-top:14px;">
            <div class="field-group">
              <label for="goal-card-total">Teto cartões (R$)</label>
              <input type="number" id="goal-card-total" value="${cardLimit}" step="100" min="0" />
            </div>
            <div class="field-group">
              <label for="goal-savings-pct">Meta de sobra (%)</label>
              <input type="number" id="goal-savings-pct" value="${goals.savingsTargetPct || 15}" step="1" min="1" max="60" />
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title-row">
            <h3>🏢 Balancete do Imóvel Alugado (N.I)</h3>
            <span class="badge ${period.balancoImovel >= 0 ? 'badge-success' : 'badge-warning'}">${period.balancoImovel >= 0 ? 'Auto-sustentável' : 'Exige complemento'}</span>
          </div>
          <div class="calc-result" style="margin-top:4px;">
            <div style="display:flex;justify-content:space-between;"><span>(+) ALUGUEL N.I</span><strong class="text-success privacy-blur">${window.FMT.brl(period.aluguelNI)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>(−) CX. AP (Financiamento)</span><strong class="text-danger privacy-blur">${window.FMT.brl(period.cxAp)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>(−) COND.BV (Condomínio)</span><strong class="text-danger privacy-blur">${window.FMT.brl(period.condBv)}</strong></div>
            <hr style="border:none;border-top:1px solid var(--border);margin:4px 0;" />
            <div style="display:flex;justify-content:space-between;"><span>Resultado Líquido</span><strong class="${period.balancoImovel >= 0 ? 'text-success' : 'text-warning'} privacy-blur">${window.FMT.brl(period.balancoImovel)}</strong></div>
          </div>
          <p class="muted small" style="margin:10px 0 0;">Este bloco isola o desempenho do imóvel para não distorcer o custo de vida real da casa.</p>
        </div>
      </div>

      <!-- Tetos por Cartão / Categoria -->
      <div class="card">
        <div class="card-title-row">
          <h3>🎯 Tetos por Cartão &amp; Contas Variáveis</h3>
          <button class="btn btn-primary btn-sm" id="btn-save-goals">💾 Salvar Metas na Planilha</button>
        </div>
        <div class="grid-2" style="margin-top:8px;">
          ${[...period.cartoesList, ...period.fixasList.filter(f => ['LUZ', 'GÁS', 'EXTRA 1', 'EXTRA 2'].includes(f.label.toUpperCase()))].map(item => {
            const lim = Number(limits[item.label] || 0);
            const pct = lim > 0 ? Math.round((item.current / lim) * 100) : 0;
            const st = pct > 100 ? 'danger' : pct >= 80 ? 'warning' : 'success';
            return `
              <div class="rule-box">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong>${window.FMT.escapeHtml(item.label)}</strong>
                  <span class="small privacy-blur">Atual: <strong>${window.FMT.brl(item.current)}</strong></span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="small muted">Teto R$</span>
                  <input type="number" class="goal-cat-input" data-cat-label="${window.FMT.escapeHtml(item.label)}" value="${lim || ''}" placeholder="Sem teto" step="50" min="0" />
                </div>
                ${lim > 0 ? `
                  <div class="progress-track">
                    <div class="progress-fill ${st}" style="width:${Math.min(100, pct)}%"></div>
                  </div>
                  <span class="small muted">${pct}% do limite mensal</span>
                ` : '<span class="small muted">Defina um valor para ativar o alerta visual</span>'}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  /* ========================================================================
   * EVENTOS DINÂMICOS POR RENDERIZAÇÃO
   * ======================================================================== */
  function bindDynamicEvents(period, yearSummary, goals) {
    document.getElementById('btn-banner-connect')?.addEventListener('click', openSettingsModal);

    // Clique em meses no gráfico de barras
    document.querySelectorAll('.chart-month-group').forEach(g => {
      g.addEventListener('click', () => {
        state.selectedMonthIdx = Number(g.dataset.monthIdx);
        syncHeaderControls();
        render();
      });
    });

    // Atalhos entre abas
    document.querySelectorAll('[data-goto-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.gotoTab));
    });

    // Sub-abas da aba Planilha
    document.querySelectorAll('[data-subtab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.sheetSubTab = btn.dataset.subtab;
        render();
      });
    });

    // Busca no histórico
    document.getElementById('tx-search-input')?.addEventListener('input', (e) => {
      state.txSearch = e.target.value;
      render();
      const el = document.getElementById('tx-search-input');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });

    document.getElementById('btn-empty-add')?.addEventListener('click', () => openTxModal({}));
    document.getElementById('btn-add-in-group')?.addEventListener('click', () => openTxModal({ group: state.sheetSubTab, mode: 'add' }));

    // Ações rápidas (+ Somar / ✏️ Editar) nas linhas da planilha
    document.querySelectorAll('.btn-quick-add').forEach(btn => {
      btn.addEventListener('click', () => openTxModal({
        group: btn.dataset.group,
        row: Number(btn.dataset.row),
        mode: 'add'
      }));
    });
    document.querySelectorAll('.btn-quick-set').forEach(btn => {
      btn.addEventListener('click', () => openTxModal({
        group: btn.dataset.group,
        row: Number(btn.dataset.row),
        mode: 'set'
      }));
    });

    // Excluir lançamento do histórico
    document.querySelectorAll('.btn-del-tx').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Excluir este lançamento do histórico? (Se foi uma soma "+ Lançar", o valor também será estornado da célula na planilha.)')) return;
        try {
          state.syncing = true; updateSyncBadge();
          state.data = await window.FinanceAPI.deleteTransaction(btn.dataset.txId, true);
          toast('Lançamento excluído e planilha atualizada!', 'success');
          render();
        } catch (err) {
          toast('Erro ao excluir: ' + err.message, 'error');
        } finally {
          state.syncing = false; updateSyncBadge();
        }
      });
    });

    // Aba Faturas: filtros, período e checkbox
    document.querySelectorAll('[data-bfilter]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.billsFilter = btn.dataset.bfilter;
        render();
      });
    });

    document.querySelectorAll('.bill-check').forEach(chk => {
      chk.addEventListener('change', async () => {
        const row = Number(chk.dataset.billRow);
        const paid = chk.checked;
        try {
          state.syncing = true; updateSyncBadge();
          state.data = await window.FinanceAPI.toggleBill(row, paid);
          toast(paid ? 'Fatura marcada como paga na planilha!' : 'Fatura marcada como pendente.', 'success');
          render();
        } catch (err) {
          chk.checked = !paid;
          toast('Erro ao atualizar fatura: ' + err.message, 'error');
        } finally {
          state.syncing = false; updateSyncBadge();
        }
      });
    });

    const handleVencPeriodChange = async () => {
      const y = document.getElementById('venc-year-sel')?.value || '2026';
      const m = document.getElementById('venc-month-sel')?.value || 'AUTOMÁTICO';
      try {
        state.syncing = true; updateSyncBadge();
        state.data = await window.FinanceAPI.setVencPeriod(y, m);
        toast('Referência de VENC FATURAS atualizada para ' + m + '/' + y + '!', 'success');
        render();
      } catch (err) {
        toast('Erro ao mudar referência: ' + err.message, 'error');
      } finally {
        state.syncing = false; updateSyncBadge();
      }
    };
    document.getElementById('venc-year-sel')?.addEventListener('change', handleVencPeriodChange);
    document.getElementById('venc-month-sel')?.addEventListener('change', handleVencPeriodChange);

    // Salvar metas na aba Metas
    document.getElementById('btn-save-goals')?.addEventListener('click', async () => {
      const newGoals = {
        cardTotalLimit: Number(document.getElementById('goal-card-total')?.value || 3200),
        savingsTargetPct: Number(document.getElementById('goal-savings-pct')?.value || 15),
        emergencyMonths: goals.emergencyMonths || 6,
        categoryLimits: { ...(goals.categoryLimits || {}) }
      };
      document.querySelectorAll('.goal-cat-input').forEach(inp => {
        const val = Number(inp.value || 0);
        if (val > 0) newGoals.categoryLimits[inp.dataset.catLabel] = val;
        else delete newGoals.categoryLimits[inp.dataset.catLabel];
      });
      try {
        state.syncing = true; updateSyncBadge();
        state.data = await window.FinanceAPI.saveGoals(newGoals);
        toast('Metas salvas e sincronizadas para o casal!', 'success');
        render();
      } catch (err) {
        toast('Erro ao salvar metas: ' + err.message, 'error');
      } finally {
        state.syncing = false; updateSyncBadge();
      }
    });

    // Educação financeira
    if (state.activeTab === 'education') {
      window.FinanceEducation.bindEvents(() => render());
    }
  }

  /* ========================================================================
   * MODAL DE LANÇAMENTO / EDIÇÃO DIRETA DE CÉLULA
   * ======================================================================== */
  function openTxModal({ group = 'cartoes', row = null, mode = 'add' } = {}) {
    const targetMonth = state.selectedMonthIdx === -1
      ? window.FinanceAnalytics.detectLatestActiveMonth(state.data.years[state.selectedYear])
      : state.selectedMonthIdx;

    state.txMode = mode;
    document.getElementById('tx-year').value = state.selectedYear;
    document.getElementById('tx-month').value = String(targetMonth);
    document.getElementById('tx-group').value = group;
    document.getElementById('tx-desc').value = '';
    document.getElementById('tx-amount').value = '';

    updateTxModeUI();
    populateTxCategories(row);
    document.getElementById('modal-tx').classList.remove('hidden');
    setTimeout(() => document.getElementById('tx-amount')?.focus(), 60);
  }

  function updateTxModeUI() {
    document.querySelectorAll('[data-tx-mode]').forEach(b => {
      b.classList.toggle('active', b.dataset.txMode === state.txMode);
    });
    document.getElementById('modal-tx-title').textContent = state.txMode === 'add'
      ? 'Novo Lançamento (Somar)'
      : 'Editar Total da Célula';
    document.getElementById('tx-amount-label').textContent = state.txMode === 'add'
      ? 'Valor a somar na categoria (R$)'
      : 'Novo valor total do mês na planilha (R$)';
    updateTxCurrentHint();
  }

  function populateTxCategories(preferredRow = null) {
    const year = document.getElementById('tx-year').value;
    const group = document.getElementById('tx-group').value;
    const sel = document.getElementById('tx-category');
    const rows = state.data?.years?.[year]?.[group] || [];

    sel.innerHTML = rows.map(r => `<option value="${r.row}">${window.FMT.escapeHtml(r.label)}</option>`).join('');
    if (preferredRow && rows.some(r => r.row === Number(preferredRow))) {
      sel.value = String(preferredRow);
    }
    updateTxCurrentHint();
  }

  function updateTxCurrentHint() {
    const year = document.getElementById('tx-year').value;
    const monthIdx = Number(document.getElementById('tx-month').value);
    const group = document.getElementById('tx-group').value;
    const row = Number(document.getElementById('tx-category').value);
    const item = state.data?.years?.[year]?.[group]?.find(r => r.row === row);
    const curVal = Number(item?.values?.[monthIdx] || 0);

    const hint = document.getElementById('tx-current-hint');
    if (hint) {
      hint.textContent = `Valor atual na planilha (${MONTHS[monthIdx]}/${year}): ${window.FMT.brl(curVal)}`;
    }
    if (state.txMode === 'set' && !document.getElementById('tx-amount').value) {
      document.getElementById('tx-amount').value = curVal > 0 ? curVal.toFixed(2) : '';
    }
  }

  async function submitTx() {
    const btn = document.getElementById('btn-save-tx');
    const year = document.getElementById('tx-year').value;
    const monthIdx = Number(document.getElementById('tx-month').value);
    const row = Number(document.getElementById('tx-category').value);
    const amount = Number(String(document.getElementById('tx-amount').value).replace(',', '.'));
    const description = document.getElementById('tx-desc').value.trim();

    if (!isFinite(amount) || amount < 0 || (state.txMode === 'add' && amount <= 0)) {
      toast('Informe um valor válido.', 'error');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Salvando...';
    state.syncing = true;
    updateSyncBadge();

    try {
      state.data = await window.FinanceAPI.addTransaction({
        year,
        monthIdx,
        row,
        amount,
        mode: state.txMode,
        description
      });
      state.selectedYear = year;
      if (state.selectedMonthIdx !== -1) state.selectedMonthIdx = monthIdx;
      syncHeaderControls();
      document.getElementById('modal-tx').classList.add('hidden');
      toast(
        window.FinanceAPI.getMode() === 'live'
          ? 'Salvo direto na sua planilha Google Sheets!'
          : 'Salvo no Modo Prévia Local!',
        'success'
      );
      render();
    } catch (err) {
      toast('Erro ao salvar: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Salvar na Planilha';
      state.syncing = false;
      updateSyncBadge();
    }
  }

  /* ========================================================================
   * MODAL DE CONFIGURAÇÕES, LOGIN OTP & SEGURANÇA
   * ======================================================================== */
  function openSettingsModal() {
    const mode = window.FinanceAPI.getMode();
    const user = window.FinanceAPI.getUser();
    const url = window.FinanceAPI.getApiUrl();

    document.getElementById('cfg-api-url').value = url;
    document.getElementById('cfg-email').value = user?.email?.includes('.local') ? '' : (user?.email || '');
    document.getElementById('otp-step-1').classList.remove('hidden');
    document.getElementById('otp-step-2').classList.add('hidden');
    document.getElementById('cfg-otp-code').value = '';
    document.getElementById('cfg-pin').value = '';

    const statusBox = document.getElementById('settings-status-box');
    const logoutBtn = document.getElementById('btn-logout');
    if (mode === 'live') {
      statusBox.innerHTML = `<strong>🟢 Conectado ao Google Sheets</strong><br/>Logado como <strong>${window.FMT.escapeHtml(user?.name || user?.email)}</strong> (${user?.role}). Atualizações vão direto para a planilha e vice-versa.`;
      logoutBtn.classList.remove('hidden');
    } else {
      statusBox.innerHTML = `<strong>🟡 Modo Prévia Local</strong><br/>Para sincronizar em tempo real com sua planilha e liberar acesso exclusivo para você e sua esposa, cole a URL do Apps Script abaixo e entre com seu e-mail autorizado.`;
      logoutBtn.classList.add('hidden');
    }

    document.getElementById('modal-settings').classList.remove('hidden');
  }

  /* ========================================================================
   * EVENTOS GLOBAIS, TEMA, PRIVACIDADE & PIN LOCAL
   * ======================================================================== */
  function setupGlobalEvents() {
    // Navegação (Sidebar + Bottom Nav)
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Seletor de Ano e Mês
    document.getElementById('sel-year').addEventListener('change', (e) => {
      state.selectedYear = e.target.value;
      if (state.selectedMonthIdx !== -1 && state.data?.years?.[state.selectedYear]) {
        state.selectedMonthIdx = window.FinanceAnalytics.detectLatestActiveMonth(state.data.years[state.selectedYear]);
      }
      syncHeaderControls();
      render();
    });
    document.getElementById('sel-month').addEventListener('change', (e) => {
      state.selectedMonthIdx = Number(e.target.value);
      render();
    });

    // Botões de ação topo & FAB
    document.getElementById('btn-sync').addEventListener('click', () => syncNow(false));
    document.getElementById('btn-privacy').addEventListener('click', togglePrivacy);
    document.getElementById('btn-theme').addEventListener('click', toggleTheme);
    document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
    document.getElementById('btn-sidebar-settings').addEventListener('click', openSettingsModal);
    document.getElementById('btn-fab-add').addEventListener('click', () => openTxModal({}));
    document.getElementById('btn-sidebar-add').addEventListener('click', () => openTxModal({}));

    // Fechar modais
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.closeModal)?.classList.add('hidden');
      });
    });
    document.querySelectorAll('.modal-backdrop').forEach(bg => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.add('hidden');
      });
    });

    // Modal de Lançamento
    document.querySelectorAll('[data-tx-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.txMode = btn.dataset.txMode;
        document.getElementById('tx-amount').value = '';
        updateTxModeUI();
      });
    });
    document.getElementById('tx-year').addEventListener('change', () => populateTxCategories());
    document.getElementById('tx-group').addEventListener('change', () => populateTxCategories());
    document.getElementById('tx-month').addEventListener('change', updateTxCurrentHint);
    document.getElementById('tx-category').addEventListener('change', updateTxCurrentHint);
    document.getElementById('btn-save-tx').addEventListener('click', submitTx);

    // Modal Configurações: Fluxo OTP
    document.getElementById('btn-request-otp').addEventListener('click', async () => {
      const url = document.getElementById('cfg-api-url').value.trim();
      const email = document.getElementById('cfg-email').value.trim();
      if (!url || !url.startsWith('https://')) {
        toast('Cole a URL HTTPS do Google Apps Script (termina em /exec).', 'error');
        return;
      }
      if (!email || !email.includes('@')) {
        toast('Digite um e-mail válido autorizado na planilha.', 'error');
        return;
      }
      const btn = document.getElementById('btn-request-otp');
      btn.disabled = true;
      btn.textContent = 'Enviando código...';
      try {
        window.FinanceAPI.setApiUrl(url);
        const res = await window.FinanceAPI.requestOtp(email, url);
        toast(res.message || 'Código enviado para seu e-mail!', 'success');
        document.getElementById('otp-step-1').classList.add('hidden');
        document.getElementById('otp-step-2').classList.remove('hidden');
        document.getElementById('cfg-otp-code').focus();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '✉️ Enviar Código de 6 Dígitos por E-mail';
      }
    });

    document.getElementById('btn-cancel-otp').addEventListener('click', () => {
      document.getElementById('otp-step-2').classList.add('hidden');
      document.getElementById('otp-step-1').classList.remove('hidden');
    });

    document.getElementById('btn-verify-otp').addEventListener('click', async () => {
      const url = document.getElementById('cfg-api-url').value.trim();
      const email = document.getElementById('cfg-email').value.trim();
      const code = document.getElementById('cfg-otp-code').value.trim();
      if (code.length < 6) {
        toast('Digite os 6 dígitos recebidos no e-mail.', 'error');
        return;
      }
      const btn = document.getElementById('btn-verify-otp');
      btn.disabled = true;
      btn.textContent = 'Validando...';
      try {
        const res = await window.FinanceAPI.verifyOtp(email, code, url);
        state.data = res.data;
        document.getElementById('modal-settings').classList.add('hidden');
        toast('Conectado com sucesso! Bem-vindo(a), ' + (res.user?.name || '') + '!', 'success');
        render();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Confirmar e Conectar';
      }
    });

    // PIN Local
    document.getElementById('btn-save-pin').addEventListener('click', () => {
      const pin = document.getElementById('cfg-pin').value.replace(/\D/g, '');
      if (!pin) {
        localStorage.removeItem(K.PIN_HASH);
        toast('Bloqueio por PIN removido deste aparelho.', 'success');
        return;
      }
      if (pin.length !== 4) {
        toast('O PIN precisa ter exatamente 4 dígitos.', 'error');
        return;
      }
      localStorage.setItem(K.PIN_HASH, btoa('thtk:' + pin));
      document.getElementById('cfg-pin').value = '';
      toast('PIN de 4 dígitos ativado neste aparelho!', 'success');
    });

    // Alternar perfil demo / reset / logout
    document.getElementById('btn-demo-th').addEventListener('click', async () => {
      window.FinanceAPI.enterDemoMode('TH');
      state.data = await window.FinanceAPI.fetchSnapshot();
      document.getElementById('modal-settings').classList.add('hidden');
      toast('Prévia ativa como perfil TH.', 'success');
      render();
    });
    document.getElementById('btn-demo-tk').addEventListener('click', async () => {
      window.FinanceAPI.enterDemoMode('TK');
      state.data = await window.FinanceAPI.fetchSnapshot();
      document.getElementById('modal-settings').classList.add('hidden');
      toast('Prévia ativa como perfil TK.', 'success');
      render();
    });
    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      state.data = window.FinanceAPI.resetDemoData();
      toast('Dados da prévia restaurados para o snapshot original da planilha.', 'success');
      render();
    });
    document.getElementById('btn-logout').addEventListener('click', async () => {
      window.FinanceAPI.clearSession();
      window.FinanceAPI.enterDemoMode('TH');
      state.data = await window.FinanceAPI.fetchSnapshot();
      document.getElementById('modal-settings').classList.add('hidden');
      toast('Conta desconectada com segurança.', 'success');
      render();
    });

    // Botão Instalar PWA
    document.getElementById('btn-install-pwa')?.addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      document.getElementById('install-pwa-wrap')?.classList.add('hidden');
    });

    // Teclado PIN
    document.getElementById('pin-pad')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.pin-key');
      if (!btn) return;
      const k = btn.dataset.k;
      if (k === 'C') state.pinBuffer = '';
      else if (k === 'B') state.pinBuffer = state.pinBuffer.slice(0, -1);
      else if (state.pinBuffer.length < 4) state.pinBuffer += k;
      updatePinDots();
      if (state.pinBuffer.length === 4) verifyPinBuffer();
    });
  }

  function checkPinLock() {
    if (localStorage.getItem(K.PIN_HASH)) {
      document.getElementById('pin-overlay')?.classList.remove('hidden');
    }
  }

  function updatePinDots() {
    document.querySelectorAll('#pin-dots .pin-dot').forEach((d, idx) => {
      d.classList.toggle('filled', idx < state.pinBuffer.length);
    });
  }

  function verifyPinBuffer() {
    const saved = localStorage.getItem(K.PIN_HASH);
    if (btoa('thtk:' + state.pinBuffer) === saved) {
      state.pinBuffer = '';
      updatePinDots();
      document.getElementById('pin-overlay')?.classList.add('hidden');
    } else {
      document.getElementById('pin-msg').textContent = 'PIN incorreto — tente novamente';
      state.pinBuffer = '';
      setTimeout(updatePinDots, 180);
    }
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('[data-tab]').forEach(el => {
      el.classList.toggle('active', el.dataset.tab === tab);
    });
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function populateMonthSelects() {
    const topSel = document.getElementById('sel-month');
    const txSel = document.getElementById('tx-month');
    topSel.innerHTML =
      MONTHS_FULL.map((m, idx) => `<option value="${idx}">${m}</option>`).join('') +
      `<option value="-1">Ano Todo</option>`;
    txSel.innerHTML = MONTHS_FULL.map((m, idx) => `<option value="${idx}">${m}</option>`).join('');
  }

  function syncHeaderControls() {
    document.getElementById('sel-year').value = state.selectedYear;
    document.getElementById('sel-month').value = String(state.selectedMonthIdx);
  }

  function applySavedTheme() {
    const saved = localStorage.getItem(K.THEME) || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    const btn = document.getElementById('btn-theme');
    if (btn) btn.textContent = saved === 'dark' ? '☀️' : '🌙';
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    localStorage.setItem(K.THEME, next);
    applySavedTheme();
  }

  function applySavedPrivacy() {
    const on = localStorage.getItem(K.PRIVACY) === '1';
    document.body.classList.toggle('privacy-active', on);
    const btn = document.getElementById('btn-privacy');
    if (btn) btn.textContent = on ? '🙈' : '👁️';
  }

  function togglePrivacy() {
    const next = !document.body.classList.contains('privacy-active');
    localStorage.setItem(K.PRIVACY, next ? '1' : '0');
    applySavedPrivacy();
  }

  function toast(msg, type = 'info') {
    const wrap = document.getElementById('toast-container');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  document.addEventListener('DOMContentLoaded', init);
})();

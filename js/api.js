/**
 * Cliente API Bidirecional — Google Apps Script + Modo Prévia Offline
 * Usa Content-Type text/plain;charset=utf-8 para evitar CORS preflight no GAS.
 */
window.FinanceAPI = (() => {
  const K = window.APP_CONFIG.STORAGE_KEYS;

  function getApiUrl() {
    return (localStorage.getItem(K.API_URL) || '').trim();
  }

  function setApiUrl(url) {
    localStorage.setItem(K.API_URL, (url || '').trim());
  }

  function getToken() {
    return localStorage.getItem(K.SESSION_TOKEN) || '';
  }

  function getUser() {
    try {
      return JSON.parse(localStorage.getItem(K.SESSION_USER) || 'null');
    } catch {
      return null;
    }
  }

  function getMode() {
    const saved = localStorage.getItem(K.MODE);
    if (saved === 'live' && getApiUrl() && getToken()) return 'live';
    return 'demo';
  }

  function setSession(token, user) {
    localStorage.setItem(K.SESSION_TOKEN, token);
    localStorage.setItem(K.SESSION_USER, JSON.stringify(user));
    localStorage.setItem(K.MODE, 'live');
  }

  function clearSession() {
    localStorage.removeItem(K.SESSION_TOKEN);
    localStorage.removeItem(K.SESSION_USER);
    localStorage.setItem(K.MODE, 'demo');
  }

  function enterDemoMode(role = 'TH') {
    localStorage.setItem(K.MODE, 'demo');
    localStorage.setItem(K.SESSION_USER, JSON.stringify({
      email: role === 'TH' ? 'th@previa.local' : 'tk@previa.local',
      role,
      name: role === 'TH' ? 'Perfil TH' : 'Perfil TK'
    }));
  }

  function buildInitialDemoData() {
    const seed = JSON.parse(JSON.stringify(window.SEED_DATA));
    seed.syncedAt = new Date().toISOString();
    seed.goals = JSON.parse(JSON.stringify(window.APP_CONFIG.DEFAULT_GOALS));
    seed.transactions = [
      {
        id: 'DEMO-1',
        timestamp: new Date(Date.now() - 86400000 * 3).toISOString(),
        role: 'TH',
        email: 'th@previa.local',
        year: '2026',
        monthIdx: 10,
        monthLabel: 'NOV',
        group: 'cartoes',
        category: 'CARTÃO D',
        sheetRow: 39,
        mode: 'set',
        amount: 1680.00,
        newTotal: 1680.00,
        description: 'Exemplo: fechamento fatura Novembro'
      },
      {
        id: 'DEMO-2',
        timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
        role: 'TK',
        email: 'tk@previa.local',
        year: '2026',
        monthIdx: 10,
        monthLabel: 'NOV',
        group: 'fixas',
        category: 'ESCOLA',
        sheetRow: 28,
        mode: 'set',
        amount: 1100.00,
        newTotal: 1100.00,
        description: 'Exemplo: mensalidade escolar'
      },
      {
        id: 'DEMO-3',
        timestamp: new Date(Date.now() - 86400000).toISOString(),
        role: 'TH',
        email: 'th@previa.local',
        year: '2026',
        monthIdx: 10,
        monthLabel: 'NOV',
        group: 'entradas',
        category: 'ALUGUEL IMÓVEL',
        sheetRow: 10,
        mode: 'set',
        amount: 1200.00,
        newTotal: 1200.00,
        description: 'Exemplo: recebimento aluguel'
      }
    ];
    return seed;
  }

  function getDemoData() {
    try {
      const saved = localStorage.getItem(K.DEMO_DATA);
      if (saved) return JSON.parse(saved);
    } catch {}
    const fresh = buildInitialDemoData();
    localStorage.setItem(K.DEMO_DATA, JSON.stringify(fresh));
    return fresh;
  }

  function saveDemoData(data) {
    data.syncedAt = new Date().toISOString();
    localStorage.setItem(K.DEMO_DATA, JSON.stringify(data));
  }

  function resetDemoData() {
    const fresh = buildInitialDemoData();
    saveDemoData(fresh);
    return fresh;
  }

  function getCachedSnapshot() {
    try {
      const raw = localStorage.getItem(K.SNAPSHOT_CACHE);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function cacheSnapshot(data) {
    try {
      localStorage.setItem(K.SNAPSHOT_CACHE, JSON.stringify(data));
    } catch {}
  }

  async function postGas(payload, customUrl) {
    const url = (customUrl || getApiUrl()).trim();
    if (!url) throw new Error('URL do Apps Script não configurada.');

    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error('Falha na comunicação com o Google Apps Script (HTTP ' + res.status + ').');
    }

    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Resposta inesperada do servidor. Verifique se a implantação está publicada como "App da Web" com acesso "Qualquer pessoa".');
    }

    if (json.code === 'UNAUTHORIZED') {
      clearSession();
      const err = new Error(json.error || 'Sessão expirada.');
      err.code = 'UNAUTHORIZED';
      throw err;
    }

    if (!json.ok) {
      throw new Error(json.error || 'Operação não concluída.');
    }
    return json;
  }

  async function ping(url) {
    return postGas({ action: 'ping' }, url);
  }

  async function requestOtp(email, url) {
    return postGas({ action: 'request_otp', email }, url);
  }

  async function verifyOtp(email, code, url) {
    const resp = await postGas({ action: 'verify_otp', email, code }, url);
    if (url) setApiUrl(url);
    setSession(resp.token, resp.user);
    if (resp.data) cacheSnapshot(resp.data);
    return resp;
  }

  async function fetchSnapshot() {
    if (getMode() === 'demo') {
      return getDemoData();
    }
    const resp = await postGas({ action: 'get_snapshot', token: getToken() });
    if (resp.user) {
      localStorage.setItem(K.SESSION_USER, JSON.stringify(resp.user));
    }
    cacheSnapshot(resp.data);
    return resp.data;
  }

  function recomputeDemoVencAmounts(data) {
    const vf = data.vencFaturas;
    if (!vf || !vf.items) return;
    const yearObj = data.years[vf.year];
    if (!yearObj) return;
    let mIdx = window.APP_CONFIG.MONTHS.indexOf(vf.month);
    const allRows = [...yearObj.fixas, ...yearObj.cartoes];

    vf.items.forEach((bill) => {
      const match = allRows.find(r => r.label.trim().toUpperCase() === bill.label.trim().toUpperCase());
      if (!match) return;
      if (mIdx >= 0) {
        bill.amount = Number(match.values[mIdx] || 0);
      } else {
        // AUTOMÁTICO: último mês preenchido
        let lastVal = 0;
        for (let i = 11; i >= 0; i--) {
          if (match.values[i] !== null && match.values[i] !== undefined) {
            lastVal = Number(match.values[i]);
            break;
          }
        }
        bill.amount = lastVal;
      }
    });
  }

  async function addTransaction({ year, monthIdx, row, amount, mode = 'add', description = '' }) {
    if (getMode() === 'demo') {
      const data = getDemoData();
      const yObj = data.years[year];
      if (!yObj) throw new Error('Ano não encontrado.');
      let found = null;
      let group = '';
      for (const g of ['entradas', 'fixas', 'cartoes']) {
        const item = yObj[g].find(r => r.row === Number(row));
        if (item) { found = item; group = g; break; }
      }
      if (!found) throw new Error('Categoria não encontrada.');
      const cur = Number(found.values[monthIdx] || 0);
      const next = mode === 'add'
        ? Math.round((cur + Number(amount)) * 100) / 100
        : Math.round(Number(amount) * 100) / 100;
      found.values[monthIdx] = next;

      const user = getUser() || { role: 'TH', email: 'th@previa.local' };
      const tx = {
        id: 'DEMO-' + Date.now(),
        timestamp: new Date().toISOString(),
        role: user.role,
        email: user.email,
        year,
        monthIdx,
        monthLabel: window.APP_CONFIG.MONTHS[monthIdx],
        group,
        category: found.label,
        sheetRow: Number(row),
        mode,
        amount: Math.round(Number(amount) * 100) / 100,
        newTotal: next,
        description: description || (mode === 'add' ? 'Lançamento rápido' : 'Atualização mensal')
      };
      data.transactions = [tx, ...(data.transactions || [])];
      recomputeDemoVencAmounts(data);
      saveDemoData(data);
      return data;
    }

    const resp = await postGas({
      action: 'add_transaction',
      token: getToken(),
      year,
      monthIdx,
      row,
      amount,
      mode,
      description
    });
    cacheSnapshot(resp.data);
    return resp.data;
  }

  async function deleteTransaction(txId, revertCell = true) {
    if (getMode() === 'demo') {
      const data = getDemoData();
      const idx = (data.transactions || []).findIndex(t => t.id === txId);
      if (idx === -1) return data;
      const tx = data.transactions[idx];
      if (revertCell && tx.mode === 'add') {
        const yObj = data.years[tx.year];
        if (yObj && yObj[tx.group]) {
          const item = yObj[tx.group].find(r => r.row === tx.sheetRow);
          if (item) {
            const cur = Number(item.values[tx.monthIdx] || 0);
            item.values[tx.monthIdx] = Math.max(0, Math.round((cur - Number(tx.amount)) * 100) / 100);
          }
        }
      }
      data.transactions.splice(idx, 1);
      recomputeDemoVencAmounts(data);
      saveDemoData(data);
      return data;
    }
    const resp = await postGas({
      action: 'delete_transaction',
      token: getToken(),
      txId,
      revertCell
    });
    cacheSnapshot(resp.data);
    return resp.data;
  }

  async function toggleBill(row, paid) {
    if (getMode() === 'demo') {
      const data = getDemoData();
      const item = (data.vencFaturas?.items || []).find(b => b.row === Number(row));
      if (item) item.paid = Boolean(paid);
      saveDemoData(data);
      return data;
    }
    const resp = await postGas({
      action: 'toggle_bill',
      token: getToken(),
      row,
      paid
    });
    cacheSnapshot(resp.data);
    return resp.data;
  }

  async function setVencPeriod(year, month) {
    if (getMode() === 'demo') {
      const data = getDemoData();
      data.vencFaturas.year = String(year);
      data.vencFaturas.month = String(month).toUpperCase();
      recomputeDemoVencAmounts(data);
      saveDemoData(data);
      return data;
    }
    const resp = await postGas({
      action: 'set_venc_period',
      token: getToken(),
      year,
      month
    });
    cacheSnapshot(resp.data);
    return resp.data;
  }

  async function saveGoals(goals) {
    if (getMode() === 'demo') {
      const data = getDemoData();
      data.goals = goals;
      saveDemoData(data);
      return data;
    }
    const resp = await postGas({
      action: 'save_goals',
      token: getToken(),
      goals
    });
    cacheSnapshot(resp.data);
    return resp.data;
  }

  return {
    getApiUrl,
    setApiUrl,
    getToken,
    getUser,
    getMode,
    setSession,
    clearSession,
    enterDemoMode,
    getCachedSnapshot,
    resetDemoData,
    ping,
    requestOtp,
    verifyOtp,
    fetchSnapshot,
    addTransaction,
    deleteTransaction,
    toggleBill,
    setVencPeriod,
    saveGoals
  };
})();

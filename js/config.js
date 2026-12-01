/**
 * Configurações globais e utilitários de formatação do Finanças TH & TK
 */
window.APP_CONFIG = {
  APP_NAME: 'Finanças TH & TK',
  STORAGE_KEYS: {
    API_URL: 'thtk_api_url_v1',
    SESSION_TOKEN: 'thtk_session_token_v1',
    SESSION_USER: 'thtk_session_user_v1',
    SNAPSHOT_CACHE: 'thtk_snapshot_cache_v1',
    DEMO_DATA: 'thtk_demo_data_v1',
    MODE: 'thtk_mode_v1', // 'live' | 'demo'
    THEME: 'thtk_theme_v1', // 'light' | 'dark'
    PRIVACY: 'thtk_privacy_v1',
    PIN_HASH: 'thtk_pin_hash_v1',
    EDU_PROGRESS: 'thtk_edu_progress_v1'
  },
  MONTHS: ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'],
  MONTHS_FULL: [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ],
  YEARS: ['2025', '2026', '2027'],
  // Metas padrão iniciais (editáveis pelo casal e sincronizadas na aba METAS_APP)
  DEFAULT_GOALS: {
    cardTotalLimit: 3200,
    savingsTargetPct: 15,
    emergencyMonths: 6,
    categoryLimits: {
      'STD M': 1500,
      'NUBANK M': 1000,
      'ITAU M': 400,
      'ITAU V': 400,
      'M. PAGO V': 300,
      'M. LIVRE L/C': 200,
      'LUZ': 280,
      'GÁS': 250
    }
  }
};

window.FMT = {
  brl(val) {
    const num = Number(val || 0);
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  },
  brlShort(val) {
    const n = Number(val || 0);
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1000) {
      return sign + 'R$ ' + (abs / 1000).toFixed(1).replace('.', ',') + 'k';
    }
    return sign + 'R$ ' + Math.round(abs);
  },
  pct(val, digits = 1) {
    return Number(val || 0).toFixed(digits).replace('.', ',') + '%';
  },
  dateBr(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch {
      return String(iso);
    }
  },
  escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
};

/**
 * Motor de Inteligência Financeira — Cálculos fiéis à planilha TH & TK
 * Replica exatamente todas as fórmulas de 2025/2026/2027/RESUMO + gera alertas e score.
 */
window.FinanceAnalytics = (() => {
  function median(nums) {
    const valid = nums.filter(v => v !== null && v !== undefined && isFinite(v)).sort((a, b) => a - b);
    if (!valid.length) return 0;
    const mid = Math.floor(valid.length / 2);
    return valid.length % 2 !== 0 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
  }

  function sum(nums) {
    return nums.reduce((acc, v) => acc + (Number(v) || 0), 0);
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function findRowByKeywords(rows, keywords) {
    return rows.find(r => {
      const up = r.label.toUpperCase();
      return keywords.some(k => up.includes(k));
    });
  }

  /**
   * Calcula métricas completas para um mês específico (0..11) ou para o ano inteiro (monthIdx === -1).
   */
  function computePeriod(yearObj, monthIdx) {
    if (!yearObj) return null;

    const getVal = (row) => {
      if (monthIdx === -1) return round2(sum(row.values));
      return round2(row.values[monthIdx] || 0);
    };

    const entradasList = yearObj.entradas.map(r => ({
      ...r,
      current: getVal(r),
      median: round2(median(r.values)),
      yearTotal: round2(sum(r.values)),
      isBenefit: r.label.toUpperCase().includes('BENEFÍCIO') || r.label.toUpperCase().includes('BENEFICIO')
    }));

    const fixasList = yearObj.fixas.map(r => ({
      ...r,
      current: getVal(r),
      median: round2(median(r.values)),
      yearTotal: round2(sum(r.values))
    }));

    const cartoesList = yearObj.cartoes.map(r => ({
      ...r,
      current: getVal(r),
      median: round2(median(r.values)),
      yearTotal: round2(sum(r.values))
    }));

    // Entradas (idêntico às fórmulas da planilha: B13, B15, B16, B18)
    const entradaBruta = round2(sum(entradasList.map(r => r.current)));
    const beneficiosTotal = round2(sum(entradasList.filter(r => r.isBenefit).map(r => r.current)));
    const entradaLivre = round2(entradaBruta - beneficiosTotal); // TOTAL S/ BENEFÍCIOS (Row 18)

    const totalTH = round2(sum(
      entradasList
        .filter(r => r.label.toUpperCase().includes('SALÁRIO TH') || r.label.toUpperCase().includes('SALARIO TH'))
        .map(r => r.current)
    ));
    const totalTK = round2(sum(
      entradasList
        .filter(r => r.label.toUpperCase().includes('TK'))
        .map(r => r.current)
    ));
    const aluguelNI = round2((findRowByKeywords(entradasList, ['ALUGUEL']) || { current: 0 }).current);
    const extrasEntrada = round2(sum(
      entradasList
        .filter(r => r.label.toUpperCase().includes('EXTRA') || r.label.toUpperCase().includes('OUTROS'))
        .map(r => r.current)
    ));

    // Despesas Fixas (Row 32 = TOTAL MÊS; Row 33 = CUSTO FIXO sem CX.AP e COND.BV)
    const fixasTotal = round2(sum(fixasList.map(r => r.current)));
    const cxAp = round2((findRowByKeywords(fixasList, ['CX. AP', 'CAIXA']) || { current: 0 }).current);
    const condBv = round2((findRowByKeywords(fixasList, ['COND.BV', 'CONDOMÍNIO - B.V']) || { current: 0 }).current);
    const custoImovelAlugado = round2(cxAp + condBv);
    const balancoImovel = round2(aluguelNI - custoImovelAlugado);
    const custoFixoCasa = round2(Math.max(0, fixasTotal - custoImovelAlugado));

    // Cartões de Crédito (Row 42)
    const cartoesTotal = round2(sum(cartoesList.map(r => r.current)));

    // Totais & Saldo (Row 43 = DESPESA TOTAL, Row 44 = SALDO = B18 - B43)
    const despesaTotal = round2(fixasTotal + cartoesTotal);
    const saldo = round2(entradaLivre - despesaTotal);

    // Percentuais
    const pctCartaoRenda = entradaLivre > 0 ? (cartoesTotal / entradaLivre) * 100 : 0;
    const pctFixasRenda = entradaLivre > 0 ? (fixasTotal / entradaLivre) * 100 : 0;
    const pctComprometido = entradaLivre > 0 ? (despesaTotal / entradaLivre) * 100 : 0;
    const pctEconomia = entradaLivre > 0 ? (saldo / entradaLivre) * 100 : 0;

    // Participação na renda (TH vs TK sem aluguel/extras)
    const somaSalariosCasal = totalTH + totalTK;
    const shareTH = somaSalariosCasal > 0 ? (totalTH / somaSalariosCasal) * 100 : 50;
    const shareTK = somaSalariosCasal > 0 ? (totalTK / somaSalariosCasal) * 100 : 50;

    // Top despesas combinadas
    const allExpenses = [
      ...fixasList.map(i => ({ ...i, group: 'fixas' })),
      ...cartoesList.map(i => ({ ...i, group: 'cartoes' }))
    ].filter(i => i.current > 0).sort((a, b) => b.current - a.current);

    return {
      monthIdx,
      entradasList,
      fixasList,
      cartoesList,
      entradaBruta,
      beneficiosTotal,
      entradaLivre,
      totalTH,
      totalTK,
      aluguelNI,
      extrasEntrada,
      fixasTotal,
      custoFixoCasa,
      cxAp,
      condBv,
      custoImovelAlugado,
      balancoImovel,
      cartoesTotal,
      despesaTotal,
      saldo,
      pctCartaoRenda,
      pctFixasRenda,
      pctComprometido,
      pctEconomia,
      shareTH,
      shareTK,
      allExpenses
    };
  }

  /**
   * Série mensal de 12 meses para gráficos e detecção de tendências
   */
  function computeMonthlySeries(yearObj) {
    if (!yearObj) return [];
    return window.APP_CONFIG.MONTHS.map((label, idx) => {
      const m = computePeriod(yearObj, idx);
      return {
        monthIdx: idx,
        label,
        entradaLivre: m.entradaLivre,
        despesaTotal: m.despesaTotal,
        fixasTotal: m.fixasTotal,
        cartoesTotal: m.cartoesTotal,
        saldo: m.saldo,
        hasData: m.entradaLivre > 0 || m.despesaTotal > 0
      };
    });
  }

  /**
   * Detecta o último mês com movimentação real em um ano (para abrir sempre no mês relevante!)
   */
  function detectLatestActiveMonth(yearObj) {
    if (!yearObj) return 0;
    const series = computeMonthlySeries(yearObj);
    for (let i = 11; i >= 0; i--) {
      if (series[i].hasData) return i;
    }
    return new Date().getMonth();
  }

  /**
   * Score de Saúde Financeira (0 a 100) + Semáforo + Alertas inteligentes personalizados
   */
  function evaluateHealth(period, prevPeriod, vencFaturas, goals) {
    const g = { ...window.APP_CONFIG.DEFAULT_GOALS, ...(goals || {}) };
    const alerts = [];

    if (!period || (period.entradaLivre === 0 && period.despesaTotal === 0)) {
      return {
        score: 0,
        status: 'neutral',
        label: 'Sem lançamentos',
        summary: 'Este período ainda não possui valores registrados na planilha.',
        alerts: [{
          level: 'info',
          title: 'Mês em aberto',
          text: 'Use o botão "+ Lançar" para registrar salários, contas fixas ou faturas deste mês.'
        }]
      };
    }

    let score = 100;

    // 1. Saldo (peso 40)
    if (period.saldo < 0) {
      const deficitPct = period.entradaLivre > 0 ? Math.abs(period.saldo) / period.entradaLivre : 1;
      score -= Math.min(40, Math.round(18 + deficitPct * 90));
      alerts.push({
        level: 'danger',
        title: 'Mês no vermelho (' + window.FMT.brl(period.saldo) + ')',
        text: 'As despesas superaram as entradas sem benefícios. Para empatar este mês, seria necessário reduzir ' + window.FMT.brl(Math.abs(period.saldo)) + ' em gastos variáveis/cartões.'
      });
    } else if (period.pctEconomia < (g.savingsTargetPct || 15)) {
      score -= 12;
      alerts.push({
        level: 'warning',
        title: 'Sobra abaixo da meta de ' + (g.savingsTargetPct || 15) + '%',
        text: 'Vocês fecharam no azul com ' + window.FMT.brl(period.saldo) + ' (' + window.FMT.pct(period.pctEconomia) + ' da renda livre). O ideal de mercado é poupar ao menos ' + (g.savingsTargetPct || 15) + '%.'
      });
    } else {
      alerts.push({
        level: 'success',
        title: 'Excelente! Meta de poupança batida',
        text: 'Saldo positivo de ' + window.FMT.brl(period.saldo) + ' (' + window.FMT.pct(period.pctEconomia) + ' da renda livre).'
      });
    }

    // 2. Peso dos Cartões de Crédito (peso 35)
    if (period.pctCartaoRenda > 45) {
      score -= 32;
      alerts.push({
        level: 'danger',
        title: 'Cartões consumindo ' + window.FMT.pct(period.pctCartaoRenda) + ' da renda livre',
        text: 'Total em cartões: ' + window.FMT.brl(period.cartoesTotal) + '. O teto saudável é até 30% da renda (' + window.FMT.brl(period.entradaLivre * 0.30) + '). Concentrar compras em 1–2 cartões reduz descontrole.'
      });
    } else if (period.pctCartaoRenda > 30) {
      score -= 16;
      alerts.push({
        level: 'warning',
        title: 'Cartões em zona de atenção (' + window.FMT.pct(period.pctCartaoRenda) + ')',
        text: 'Cartões somam ' + window.FMT.brl(period.cartoesTotal) + '. Tente aproximar do teto de ' + window.FMT.brl(g.cardTotalLimit || period.entradaLivre * 0.30) + '.'
      });
    }

    // 3. Peso das Despesas Fixas (peso 15)
    if (period.pctFixasRenda > 55) {
      score -= 14;
      alerts.push({
        level: 'warning',
        title: 'Custos fixos elevados (' + window.FMT.pct(period.pctFixasRenda) + ' da renda)',
        text: 'Regra 50/30/20 recomenda até 50% para essenciais fixos. Vale revisar contratos recorrentes.'
      });
    }

    // 4. Salto súbito em algum cartão ou conta vs mês anterior
    if (prevPeriod && prevPeriod.despesaTotal > 0) {
      const spikes = [];
      period.cartoesList.forEach((c) => {
        const prev = prevPeriod.cartoesList.find(p => p.row === c.row);
        if (prev && prev.current > 100 && c.current > prev.current * 1.3 && (c.current - prev.current) > 250) {
          const pctUp = ((c.current - prev.current) / prev.current) * 100;
          spikes.push({ label: c.label, diff: c.current - prev.current, pctUp });
        }
      });
      if (spikes.length > 0) {
        spikes.sort((a, b) => b.diff - a.diff);
        const top = spikes[0];
        alerts.push({
          level: 'warning',
          title: top.label + ' subiu +' + Math.round(top.pctUp) + '% vs mês anterior',
          text: 'Aumento de ' + window.FMT.brl(top.diff) + ' em relação ao mês passado. Vale conferir parcelas novas nessa fatura.'
        });
      }
    }

    // 5. Faturas pendentes
    if (vencFaturas && vencFaturas.items) {
      const pending = vencFaturas.items.filter(b => !b.paid && b.amount > 0);
      if (pending.length > 0) {
        const pendingTotal = round2(sum(pending.map(p => p.amount)));
        score -= Math.min(10, pending.length * 2);
        alerts.push({
          level: 'info',
          title: pending.length + (pending.length === 1 ? ' fatura pendente' : ' faturas pendentes'),
          text: 'Faltam ' + window.FMT.brl(pendingTotal) + ' para quitar no checklist de vencimentos.'
        });
      }
    }

    // 6. Imóvel alugado (insight exclusivo da planilha de vocês!)
    if (period.aluguelNI > 0 && period.custoImovelAlugado > 0) {
      if (period.balancoImovel >= 0) {
        alerts.push({
          level: 'success',
          title: 'Imóvel N.I se pagando (+' + window.FMT.brl(period.balancoImovel) + ')',
          text: 'O aluguel (' + window.FMT.brl(period.aluguelNI) + ') cobriu CX. AP + COND.BV (' + window.FMT.brl(period.custoImovelAlugado) + ') com superávit.'
        });
      } else {
        alerts.push({
          level: 'info',
          title: 'Imóvel N.I com complemento de ' + window.FMT.brl(Math.abs(period.balancoImovel)),
          text: 'Aluguel (' + window.FMT.brl(period.aluguelNI) + ') vs CX. AP + COND.BV (' + window.FMT.brl(period.custoImovelAlugado) + ').'
        });
      }
    }

    score = Math.max(5, Math.min(100, Math.round(score)));
    let status = 'success';
    let label = 'Saúde Excelente';
    if (score < 50) {
      status = 'danger';
      label = 'Alerta Crítico';
    } else if (score < 75) {
      status = 'warning';
      label = 'Requer Atenção';
    }

    const summary = status === 'success'
      ? 'Orçamento equilibrado: entradas cobrem as despesas com folga saudável.'
      : status === 'warning'
        ? 'Finanças sob controle parcial, mas cartões ou margem de sobra pedem ajuste.'
        : 'Despesas acima da capacidade mensal livre — priorize conter cartões de crédito.';

    return { score, status, label, summary, alerts };
  }

  return {
    median,
    sum,
    round2,
    computePeriod,
    computeMonthlySeries,
    detectLatestActiveMonth,
    evaluateHealth
  };
})();

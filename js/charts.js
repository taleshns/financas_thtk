/**
 * Gráficos SVG responsivos e leves (100% offline, sem dependência de CDN)
 */
window.FinanceCharts = (() => {
  /**
   * Gráfico de barras agrupadas (Entradas vs Despesas) com clique para selecionar o mês
   */
  function renderMonthlyBarChart(series, activeMonthIdx) {
    const W = 720;
    const H = 230;
    const padL = 52;
    const padR = 14;
    const padT = 18;
    const padB = 34;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;

    const maxVal = Math.max(
      1000,
      ...series.map(s => Math.max(s.entradaLivre, s.despesaTotal))
    );
    const niceMax = Math.ceil(maxVal / 2000) * 2000;
    const slotW = chartW / 12;
    const barW = Math.min(18, slotW * 0.34);

    // Linhas de grade horizontais (4 níveis)
    let gridSvg = '';
    for (let i = 0; i <= 4; i++) {
      const val = (niceMax / 4) * i;
      const y = padT + chartH - (val / niceMax) * chartH;
      gridSvg += `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="chart-grid-line" />
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${window.FMT.brlShort(val)}</text>
      `;
    }

    let barsSvg = '';
    series.forEach((s, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const hIn = (s.entradaLivre / niceMax) * chartH;
      const hOut = (s.despesaTotal / niceMax) * chartH;
      const yIn = padT + chartH - hIn;
      const yOut = padT + chartH - hOut;
      const isSelected = idx === activeMonthIdx;

      const highlightBg = isSelected
        ? `<rect x="${(padL + idx * slotW + 2).toFixed(1)}" y="${padT - 6}" width="${(slotW - 4).toFixed(1)}" height="${chartH + 34}" rx="10" class="chart-slot-active" />`
        : '';

      const statusDotColor = !s.hasData ? 'transparent' : (s.saldo >= 0 ? '#10b981' : '#ef4444');

      barsSvg += `
        <g class="chart-month-group" data-month-idx="${idx}" style="cursor:pointer;">
          ${highlightBg}
          <rect x="${(cx - barW - 1.5).toFixed(1)}" y="${yIn.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, hIn).toFixed(1)}" rx="4" class="bar-income" opacity="${s.hasData ? 1 : 0.2}">
            <title>${s.label} — Entradas: ${window.FMT.brl(s.entradaLivre)}</title>
          </rect>
          <rect x="${(cx + 1.5).toFixed(1)}" y="${yOut.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, hOut).toFixed(1)}" rx="4" class="bar-expense" opacity="${s.hasData ? 1 : 0.2}">
            <title>${s.label} — Despesas: ${window.FMT.brl(s.despesaTotal)} | Saldo: ${window.FMT.brl(s.saldo)}</title>
          </rect>
          <circle cx="${cx.toFixed(1)}" cy="${(padT + chartH + 25).toFixed(1)}" r="3" fill="${statusDotColor}" />
          <text x="${cx.toFixed(1)}" y="${(padT + chartH + 16).toFixed(1)}" text-anchor="middle" class="chart-month-label ${isSelected ? 'active' : ''}">${s.label}</text>
        </g>
      `;
    });

    return `
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Evolução mensal de entradas e despesas">
        ${gridSvg}
        ${barsSvg}
      </svg>
    `;
  }

  /**
   * Gráfico de Donut (Fixas vs Cartões vs Sobra)
   */
  function renderDonutChart(segments, centerTitle, centerSub) {
    const total = segments.reduce((a, s) => a + Math.max(0, s.value), 0);
    const size = 164;
    const r = 60;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    let arcs = '';
    if (total <= 0) {
      arcs = `<circle cx="82" cy="82" r="${r}" fill="none" stroke="var(--border)" stroke-width="18" />`;
    } else {
      segments.forEach((seg) => {
        if (seg.value <= 0) return;
        const pct = seg.value / total;
        const dash = pct * circ;
        arcs += `
          <circle cx="82" cy="82" r="${r}" fill="none"
            stroke="${seg.color}" stroke-width="18"
            stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}"
            stroke-dashoffset="${(-offset).toFixed(2)}"
            transform="rotate(-90 82 82)"
            stroke-linecap="butt">
            <title>${seg.label}: ${window.FMT.brl(seg.value)} (${window.FMT.pct(pct * 100)})</title>
          </circle>
        `;
        offset += dash;
      });
    }

    return `
      <div class="donut-wrap">
        <svg viewBox="0 0 ${size} ${size}" class="donut-svg">
          ${arcs}
          <text x="82" y="78" text-anchor="middle" class="donut-center-val">${centerTitle}</text>
          <text x="82" y="96" text-anchor="middle" class="donut-center-sub">${centerSub}</text>
        </svg>
      </div>
    `;
  }

  /**
   * Gauge semicircular para Score de Saúde Financeira (0..100)
   */
  function renderScoreGauge(score, status) {
    const colorMap = {
      success: '#10b981',
      warning: '#f59e0b',
      danger: '#ef4444',
      neutral: '#94a3b8'
    };
    const color = colorMap[status] || '#4f46e5';
    const r = 44;
    const halfCirc = Math.PI * r;
    const filled = (Math.max(0, Math.min(100, score)) / 100) * halfCirc;

    return `
      <svg viewBox="0 0 112 70" class="score-gauge">
        <path d="M 12 58 A 44 44 0 0 1 100 58" fill="none" stroke="var(--surface-3)" stroke-width="10" stroke-linecap="round" />
        <path d="M 12 58 A 44 44 0 0 1 100 58" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round"
          stroke-dasharray="${filled.toFixed(1)} ${halfCirc.toFixed(1)}" />
        <text x="56" y="50" text-anchor="middle" class="score-gauge-num" fill="${color}">${score}</text>
        <text x="56" y="64" text-anchor="middle" class="score-gauge-lbl">DE 100</text>
      </svg>
    `;
  }

  return {
    renderMonthlyBarChart,
    renderDonutChart,
    renderScoreGauge
  };
})();

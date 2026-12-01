/**
 * Módulo de Educação Financeira Interativa — Personalizado com os dados reais do casal TH & TK
 */
window.FinanceEducation = (() => {
  const K = window.APP_CONFIG.STORAGE_KEYS.EDU_PROGRESS;

  const LESSONS = [
    {
      id: 'regra-50-30-20',
      tag: 'Planejamento',
      duration: '3 min',
      title: 'Regra 50 / 30 / 20 adaptada para casais',
      summary: 'Como equilibrar contas fixas, lazer/cartões e reserva sem sentir que o dinheiro sumiu.',
      bullets: [
        '50% para Necessidades Essenciais: moradia (AP.DEZ), energia, gás, internet, escola e alimentação base.',
        '30% para Estilo de Vida e Cartões: compras parceladas, passeios, assinaturas e imprevistos leves.',
        '20% para Futuro e Liberdade: reserva de emergência, quitação de dívidas e investimentos.',
        'Dica prática para vocês: mantenham os benefícios (VR/VA) separados no cálculo do saldo livre — exatamente como vocês já fazem na planilha!'
      ],
      action: 'Defina um teto mensal para cartões na aba Metas abaixo de 30% da renda sem benefícios.'
    },
    {
      id: 'armadilha-cartoes',
      tag: 'Cartões de Crédito',
      duration: '4 min',
      title: 'A armadilha dos 6 cartões simultâneos',
      summary: 'Por que dividir compras em muitos cartões cria "cegueira financeira" e como consolidar.',
      bullets: [
        'Com 6 faturas vencendo em dias diferentes (10, 12, 14, 15, 16, 20), uma fatura pequena parece inofensiva — mas a soma passa fácil de 50% da renda.',
        'Regra de Ouro: escolha 1 cartão principal para gastos da casa (com limite ajustado ao teto mensal) e deixe os outros zerados ou só para recorrências específicas.',
        'Cuidado com a migração silenciosa: reduzir um cartão enquanto outro sobe mantém o déficit igual.',
        'Antes de parcelar em 6x–12x, pergunte: "essa parcela cabe no mês que vem mesmo sem renda extra?"'
      ],
      action: 'Reduza o limite no app do banco dos cartões secundários para evitar compras por impulso.'
    },
    {
      id: 'reuniao-15-min',
      tag: 'Finanças em Casal',
      duration: '3 min',
      title: 'Reunião financeira de 15 minutos (sem brigas)',
      summary: 'O ritual mensal que casais financeiramente saudáveis fazem todo dia 1º ou dia 5.',
      bullets: [
        'Agenda fixa (15 min com café, nunca na hora do estresse): abrir o app juntos no dia 5.',
        '1º olhar o saldo do mês anterior e celebrar o que melhorou.',
        '2º checar a aba Faturas para garantir que nada vença com juros.',
        '3º combinar 1 única meta prática para o mês atual (ex.: "reduzir R$ 400 no cartão principal").',
        'Transparência total elimina surpresas — os dois enxergam o mesmo número em tempo real.'
      ],
      action: 'Agendem um lembrete recorrente todo dia 5 no celular dos dois: "Check-up 15 min TH & TK".'
    },
    {
      id: 'reserva-emergencia',
      tag: 'Segurança',
      duration: '3 min',
      title: 'Reserva de Emergência em 3 passos',
      summary: 'Como construir seu colchão de segurança mesmo começando do zero ou saindo do vermelho.',
      bullets: [
        'Meta 1 (Mini-reserva): R$ 2.000 em CDB 100% CDI liquidez diária ou Tesouro Selic — evita recorrer ao rotativo do cartão em imprevistos.',
        'Meta 2 (3 meses): 3x o seu Custo Fixo da Casa (calculado automaticamente na calculadora abaixo!).',
        'Meta 3 (6 meses): tranquilidade total para qualquer mudança profissional ou reforma.',
        'Separe o valor da reserva no dia em que o salário cai ("pague-se primeiro"), não com o que sobrar.'
      ],
      action: 'Use a Calculadora de Reserva abaixo para descobrir seu número exato hoje.'
    },
    {
      id: 'regra-48h',
      tag: 'Hábitos',
      duration: '2 min',
      title: 'Regra das 48 horas e "custo em horas de trabalho"',
      summary: 'Duas técnicas psicológicas simples que cortam 20% dos gastos impulsivos.',
      bullets: [
        'Regra das 48h: qualquer compra não essencial acima de R$ 150 espera 48 horas no carrinho. Em 70% das vezes a vontade passa.',
        'Converta preço em horas trabalhadas: se uma compra custa R$ 450, pergunte quantas horas do mês vocês trabalharam por aquilo.',
        'Use o botão "+ Lançar" do app na hora da compra — registrar no momento ativa consciência imediata.'
      ],
      action: 'Combinem o pacto das 48h para compras acima de R$ 150 no cartão.'
    },
    {
      id: 'imovel-alugado',
      tag: 'Patrimônio',
      duration: '3 min',
      title: 'Gestão do imóvel alugado (Aluguel vs Custos)',
      summary: 'Por que acompanhar o resultado líquido do imóvel separado das contas da casa.',
      bullets: [
        'Na planilha de vocês, o Aluguel N.I entra nas receitas e CX. AP + COND.BV saem nas fixas.',
        'Acompanhe sempre o saldo líquido (Aluguel - Prestação - Condomínio) e reserve uma pequena fração anual para manutenção/vacância.',
        'Reajuste anual pelo índice do contrato (IGP-M/IPCA) evita que a prestação suba mais rápido que o aluguel.'
      ],
      action: 'Confira o card "Balancete do Imóvel N.I" na aba Metas.'
    }
  ];

  function getProgress() {
    try {
      return JSON.parse(localStorage.getItem(K) || '{"completed":[],"checklist":{}}');
    } catch {
      return { completed: [], checklist: {} };
    }
  }

  function saveProgress(p) {
    localStorage.setItem(K, JSON.stringify(p));
  }

  function toggleLessonDone(id) {
    const p = getProgress();
    const idx = p.completed.indexOf(id);
    if (idx >= 0) p.completed.splice(idx, 1);
    else p.completed.push(id);
    saveProgress(p);
    return p;
  }

  function toggleCoupleCheck(key) {
    const p = getProgress();
    p.checklist = p.checklist || {};
    p.checklist[key] = !p.checklist[key];
    saveProgress(p);
    return p;
  }

  function render(period, yearSummary) {
    const prog = getProgress();
    const doneCount = prog.completed.length;
    const pctDone = Math.round((doneCount / LESSONS.length) * 100);

    // Base real para pré-preencher calculadoras
    const custoFixoReal = Math.round(period?.custoFixoCasa > 0 ? period.custoFixoCasa : (yearSummary?.custoFixoCasa / 11 || 3800));
    const rendaTH = Math.round(period?.totalTH || 3550);
    const rendaTK = Math.round(period?.totalTK || 4600);
    const despesaCasa = Math.round(period?.despesaTotal || 9800);
    const totalCartoes = Math.round(period?.cartoesTotal || 5000);
    const metaEconomiaSugerida = Math.max(300, Math.round(totalCartoes * 0.2));

    // Diagnóstico real personalizado do ano
    const saldoAno = yearSummary ? yearSummary.saldo : 0;
    const pctCartaoAno = yearSummary ? yearSummary.pctCartaoRenda : 0;
    const topCard = yearSummary?.cartoesList?.slice().sort((a, b) => b.yearTotal - a.yearTotal)[0];

    const coupleChecklistItems = [
      { key: 'rev_saldo', label: 'Revisamos juntos o saldo do mês anterior' },
      { key: 'chk_faturas', label: 'Conferimos todas as faturas com vencimento nesta quinzena' },
      { key: 'teto_cartao', label: 'Alinhamos o teto de gastos nos cartões para este mês' },
      { key: 'reserva_pix', label: 'Separamos o aporte da reserva assim que o salário caiu' }
    ];

    return `
      <div class="section-header">
        <div>
          <h2>Educação Financeira do Casal</h2>
          <p class="muted">Diagnóstico baseado nos seus números reais + ferramentas práticas para virar o jogo</p>
        </div>
        <div class="edu-progress-pill">
          <span>Trilha: <strong>${doneCount}/${LESSONS.length}</strong></span>
          <div class="mini-bar"><div class="mini-bar-fill" style="width:${pctDone}%"></div></div>
        </div>
      </div>

      <!-- Diagnóstico Personalizado Real -->
      <div class="card edu-diagnosis-card">
        <div class="card-title-row">
          <h3>🧭 Diagnóstico Inteligente — Seus Números Reais</h3>
          <span class="badge ${saldoAno >= 0 ? 'badge-success' : 'badge-danger'}">${saldoAno >= 0 ? 'Ano no Azul' : 'Atenção no Ano'}</span>
        </div>
        <div class="diagnosis-grid">
          <div class="diag-box">
            <span class="diag-label">Saldo Acumulado no Ano</span>
            <strong class="diag-val privacy-blur ${saldoAno >= 0 ? 'text-success' : 'text-danger'}">${window.FMT.brl(saldoAno)}</strong>
            <p class="diag-tip">${saldoAno < 0
              ? 'Reduzindo cerca de <strong>' + window.FMT.brl(Math.abs(saldoAno) / 11) + '/mês</strong> nos cartões, vocês zeram o déficit anual.'
              : 'Excelente controle! Direcionem parte dessa sobra para sua reserva rendendo 100% CDI.'}</p>
          </div>
          <div class="diag-box">
            <span class="diag-label">Peso dos Cartões no Ano</span>
            <strong class="diag-val ${pctCartaoAno > 35 ? 'text-danger' : 'text-success'}">${window.FMT.pct(pctCartaoAno)} da renda</strong>
            <p class="diag-tip">${topCard
              ? 'Maior cartão do ano: <strong>' + window.FMT.escapeHtml(topCard.label) + '</strong> (' + window.FMT.brl(topCard.yearTotal) + '). Meta saudável: total de cartões ≤ 30%.'
              : 'Mantenha os cartões abaixo de 30% da renda livre.'}</p>
          </div>
          <div class="diag-box">
            <span class="diag-label">Reserva de 6 Meses Ideal</span>
            <strong class="diag-val privacy-blur text-primary">${window.FMT.brl(custoFixoReal * 6)}</strong>
            <p class="diag-tip">Calculada sobre seu Custo Fixo real da casa (~${window.FMT.brl(custoFixoReal)}/mês). Comece pela meta 1 de R$ 2.000!</p>
          </div>
        </div>
      </div>

      <!-- Calculadoras Interativas -->
      <h3 class="sub-section-title">🧮 Ferramentas & Calculadoras Práticas</h3>
      <div class="grid-2">
        <!-- Calc 1: Reserva de Emergência -->
        <div class="card">
          <div class="card-title-row">
            <h4>🛡️ Calculadora de Reserva de Emergência</h4>
          </div>
          <p class="muted small">Pré-preenchida com o custo fixo mensal real da planilha.</p>
          <div class="calc-form">
            <label>Custo fixo mensal da casa (R$)
              <input type="number" id="calc-res-custo" value="${custoFixoReal}" step="50" min="0" />
            </label>
            <label>Meses de proteção (3 a 12)
              <input type="range" id="calc-res-meses" value="6" min="3" max="12" />
              <span id="calc-res-meses-lbl" class="range-val">6 meses</span>
            </label>
            <label>Quanto conseguem guardar por mês (R$)
              <input type="number" id="calc-res-aporte" value="${metaEconomiaSugerida}" step="50" min="50" />
            </label>
          </div>
          <div id="calc-res-output" class="calc-result"></div>
        </div>

        <!-- Calc 2: Divisão Proporcional Justa TH vs TK -->
        <div class="card">
          <div class="card-title-row">
            <h4>⚖️ Divisão Justa das Contas (TH vs TK)</h4>
          </div>
          <p class="muted small">Calcula quanto cada um contribui de forma proporcional à renda líquida.</p>
          <div class="calc-form">
            <div class="form-row-2">
              <label>Renda líquida TH (R$)
                <input type="number" id="calc-div-th" value="${rendaTH}" step="50" min="0" />
              </label>
              <label>Renda líquida TK (R$)
                <input type="number" id="calc-div-tk" value="${rendaTK}" step="50" min="0" />
              </label>
            </div>
            <label>Total de despesas a dividir no mês (R$)
              <input type="number" id="calc-div-desp" value="${despesaCasa}" step="50" min="0" />
            </label>
          </div>
          <div id="calc-div-output" class="calc-result"></div>
        </div>

        <!-- Calc 3: Simulador de Juros Compostos (Economia dos Cartões -> Patrimônio) -->
        <div class="card">
          <div class="card-title-row">
            <h4>📈 Se economizar nos cartões e investir...</h4>
          </div>
          <p class="muted small">Veja o poder dos juros compostos aplicando a economia mensal em renda fixa (ex.: 10,5% a.a.).</p>
          <div class="calc-form">
            <div class="form-row-2">
              <label>Aporte mensal (R$)
                <input type="number" id="calc-inv-aporte" value="${metaEconomiaSugerida}" step="50" min="50" />
              </label>
              <label>Taxa anual (% a.a.)
                <input type="number" id="calc-inv-taxa" value="10.5" step="0.5" min="1" max="30" />
              </label>
            </div>
            <label>Prazo (anos)
              <input type="range" id="calc-inv-anos" value="5" min="1" max="20" />
              <span id="calc-inv-anos-lbl" class="range-val">5 anos</span>
            </label>
          </div>
          <div id="calc-inv-output" class="calc-result"></div>
        </div>

        <!-- Ritual Mensal do Casal -->
        <div class="card">
          <div class="card-title-row">
            <h4>🤝 Check-up Mensal do Casal (15 min)</h4>
            <span class="badge badge-info">Hábito</span>
          </div>
          <p class="muted small">Marquem juntos todo mês após fechar as faturas:</p>
          <div class="couple-checklist">
            ${coupleChecklistItems.map(item => {
              const checked = Boolean(prog.checklist && prog.checklist[item.key]);
              return `
                <label class="check-row ${checked ? 'checked' : ''}">
                  <input type="checkbox" class="edu-couple-chk" data-key="${item.key}" ${checked ? 'checked' : ''} />
                  <span>${item.label}</span>
                </label>
              `;
            }).join('')}
          </div>
          <div class="callout-tip">
            <strong>Estratégia Bola de Neve para os 6 cartões:</strong> escolham o menor cartão (ex.: M. LIVRE L/C ou M. PAGO V), zerem primeiro para ganhar tração psicológica, e direcionem o valor liberado para abater o maior (STD M / NUBANK M).
          </div>
        </div>
      </div>

      <!-- Trilha de Micro-lições -->
      <h3 class="sub-section-title">📚 Trilha Rápida de Educação Financeira</h3>
      <div class="lessons-grid">
        ${LESSONS.map((l) => {
          const isDone = prog.completed.includes(l.id);
          return `
            <article class="card lesson-card ${isDone ? 'lesson-done' : ''}">
              <div class="lesson-meta">
                <span class="badge badge-info">${l.tag}</span>
                <span class="muted small">⏱️ ${l.duration}</span>
              </div>
              <h4>${l.title}</h4>
              <p class="muted small">${l.summary}</p>
              <ul class="lesson-bullets">
                ${l.bullets.map(b => `<li>${b}</li>`).join('')}
              </ul>
              <div class="lesson-action-box">
                <strong>Ação prática:</strong> ${l.action}
              </div>
              <button class="btn ${isDone ? 'btn-soft-success' : 'btn-outline'} btn-sm edu-lesson-toggle" data-lesson-id="${l.id}">
                ${isDone ? '✅ Concluída — revisar depois' : 'Marcar lição como concluída'}
              </button>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function bindEvents(onStateChange) {
    // Calculadora 1: Reserva
    const updateReserva = () => {
      const custo = Number(document.getElementById('calc-res-custo')?.value || 0);
      const meses = Number(document.getElementById('calc-res-meses')?.value || 6);
      const aporte = Math.max(1, Number(document.getElementById('calc-res-aporte')?.value || 1));
      const lbl = document.getElementById('calc-res-meses-lbl');
      if (lbl) lbl.textContent = meses + ' meses';
      const meta = custo * meses;
      const tempoMeses = Math.ceil(meta / aporte);
      const anos = Math.floor(tempoMeses / 12);
      const resto = tempoMeses % 12;
      const tempoTxt = anos > 0 ? `${anos} ano(s)${resto ? ' e ' + resto + ' mês(es)' : ''}` : `${tempoMeses} mês(es)`;
      const out = document.getElementById('calc-res-output');
      if (out) {
        out.innerHTML = `
          <div><span>Meta total (${meses} meses):</span> <strong class="text-primary privacy-blur">${window.FMT.brl(meta)}</strong></div>
          <div><span>Mini-reserva inicial (1º passo):</span> <strong>R$ 2.000,00</strong> (${Math.ceil(2000 / aporte)} meses)</div>
          <div><span>Tempo estimado até a meta:</span> <strong>${tempoTxt}</strong></div>
        `;
      }
    };

    // Calculadora 2: Divisão proporcional
    const updateDivisao = () => {
      const th = Math.max(0, Number(document.getElementById('calc-div-th')?.value || 0));
      const tk = Math.max(0, Number(document.getElementById('calc-div-tk')?.value || 0));
      const desp = Math.max(0, Number(document.getElementById('calc-div-desp')?.value || 0));
      const totalRenda = th + tk;
      const pctTh = totalRenda > 0 ? th / totalRenda : 0.5;
      const pctTk = totalRenda > 0 ? tk / totalRenda : 0.5;
      const valTh = desp * pctTh;
      const valTk = desp * pctTk;
      const out = document.getElementById('calc-div-output');
      if (out) {
        out.innerHTML = `
          <div><span>TH (${window.FMT.pct(pctTh * 100)}):</span> <strong class="privacy-blur">${window.FMT.brl(valTh)}</strong> <span class="muted small">(sobra ${window.FMT.brl(th - valTh)})</span></div>
          <div><span>TK (${window.FMT.pct(pctTk * 100)}):</span> <strong class="privacy-blur">${window.FMT.brl(valTk)}</strong> <span class="muted small">(sobra ${window.FMT.brl(tk - valTk)})</span></div>
          <div class="muted small">Proporcional mantém o mesmo % de esforço para os dois.</div>
        `;
      }
    };

    // Calculadora 3: Juros compostos
    const updateInvest = () => {
      const aporte = Math.max(0, Number(document.getElementById('calc-inv-aporte')?.value || 0));
      const taxaAno = Math.max(0, Number(document.getElementById('calc-inv-taxa')?.value || 10.5)) / 100;
      const anos = Number(document.getElementById('calc-inv-anos')?.value || 5);
      const lbl = document.getElementById('calc-inv-anos-lbl');
      if (lbl) lbl.textContent = anos + (anos === 1 ? ' ano' : ' anos');
      const meses = anos * 12;
      const rMes = Math.pow(1 + taxaAno, 1 / 12) - 1;
      const totalAcum = rMes > 0 ? aporte * ((Math.pow(1 + rMes, meses) - 1) / rMes) : aporte * meses;
      const investido = aporte * meses;
      const juros = Math.max(0, totalAcum - investido);
      const out = document.getElementById('calc-inv-output');
      if (out) {
        out.innerHTML = `
          <div><span>Patrimônio em ${anos} anos:</span> <strong class="text-success privacy-blur">${window.FMT.brl(totalAcum)}</strong></div>
          <div><span>Total aportado:</span> <span class="privacy-blur">${window.FMT.brl(investido)}</span></div>
          <div><span>Ganho só em juros:</span> <strong class="text-primary privacy-blur">+ ${window.FMT.brl(juros)}</strong></div>
        `;
      }
    };

    ['calc-res-custo', 'calc-res-meses', 'calc-res-aporte'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateReserva);
    });
    ['calc-div-th', 'calc-div-tk', 'calc-div-desp'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateDivisao);
    });
    ['calc-inv-aporte', 'calc-inv-taxa', 'calc-inv-anos'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateInvest);
    });

    updateReserva();
    updateDivisao();
    updateInvest();

    document.querySelectorAll('.edu-lesson-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        toggleLessonDone(btn.dataset.lessonId);
        onStateChange();
      });
    });

    document.querySelectorAll('.edu-couple-chk').forEach(chk => {
      chk.addEventListener('change', () => {
        toggleCoupleCheck(chk.dataset.key);
        onStateChange();
      });
    });
  }

  return { render, bindEvents };
})();

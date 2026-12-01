/**
 * ============================================================================
 * FINANÇAS TH & TK — BACKEND SEGURO (GOOGLE APPS SCRIPT)
 * ============================================================================
 * Planilha-base: Planilha financeira anual (abas 2025, 2026, 2027, VENC FATURAS)
 *
 * COMO ATIVAR (resumo — veja o GUIA_ATIVACAO.md completo):
 * 1. Na sua planilha Google Sheets, clique em: Extensões → Apps Script.
 * 2. Apague qualquer código existente, cole este arquivo inteiro e salve.
 * 3. Recarregue a planilha: aparecerá o menu "💎 App Finanças THTK".
 * 4. No menu, clique em "⚙️ Configurar E-mails Autorizados (TH e TK)".
 * 5. No Apps Script, clique em: Implantar → Nova implantação → App da Web
 *    - Executar como: Eu (sua conta Google dona da planilha)
 *    - Quem pode acessar: Qualquer pessoa
 *    (A segurança é garantida no código por allowlist de 2 e-mails + OTP + HMAC)
 * 6. Copie a URL gerada (termina em /exec) e cole nas Configurações do PWA!
 * ============================================================================
 */

const CONFIG_SHEETS = {
  YEARS: ['2025', '2026', '2027'],
  VENC_SHEET: 'VENC FATURAS',
  TX_SHEET: 'LANÇAMENTOS',
  GOALS_SHEET: 'METAS_APP',
  MONTHS: ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'],
  // Faixas EDITÁVEIS (jamais sobrescreve linhas de fórmulas 13, 15, 16, 18, 32, 33, 42, 43, 44 ou colunas N/O)
  EDITABLE_RANGES: {
    entradas: { start: 5, end: 12 },
    fixas: { start: 21, end: 31 },
    cartoes: { start: 36, end: 41 }
  },
  OTP_TTL_MS: 10 * 60 * 1000,         // Código de 6 dígitos expira em 10 minutos
  SESSION_TTL_MS: 30 * 24 * 60 * 60 * 1000, // Sessão válida por 30 dias
  MAX_OTP_ATTEMPTS: 5,
  MAX_OTP_REQUESTS_WINDOW: 5,         // Máx. 5 pedidos de código em 15 min
  RATE_WINDOW_MS: 15 * 60 * 1000
};

/* ============================================================================
 * MENU PERSONALIZADO DENTRO DO GOOGLE SHEETS
 * ============================================================================ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('💎 App Finanças THTK')
    .addItem('⚙️ Configurar E-mails Autorizados (TH e TK)', 'menuConfigurarEmails')
    .addItem('📊 Preparar Abas LANÇAMENTOS e METAS_APP', 'menuPrepararAbas')
    .addSeparator()
    .addItem('🔐 Revogar Todas as Sessões (Deslogar Celulares)', 'menuRevogarSessoes')
    .addItem('ℹ️ Ver Status de Segurança', 'menuVerStatus')
    .addToUi();
}

function menuConfigurarEmails() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();

  const currentTh = props.getProperty('EMAIL_TH') || Session.getEffectiveUser().getEmail() || '';
  const currentTk = props.getProperty('EMAIL_TK') || '';
  const currentNameTh = props.getProperty('NAME_TH') || 'Usuário TH';
  const currentNameTk = props.getProperty('NAME_TK') || 'Usuário TK';

  const r1 = ui.prompt(
    'Passo 1/2 — E-mail autorizado TH',
    'Digite o e-mail do primeiro usuário (atual: ' + (currentTh || 'nenhum') + '):',
    ui.ButtonSet.OK_CANCEL
  );
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const emailTh = r1.getResponseText().trim().toLowerCase();

  const r2 = ui.prompt(
    'Passo 2/2 — E-mail autorizado TK (Esposa)',
    'Digite o e-mail da sua esposa (atual: ' + (currentTk || 'nenhum') + '):',
    ui.ButtonSet.OK_CANCEL
  );
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const emailTk = r2.getResponseText().trim().toLowerCase();

  if (!emailTh || emailTh.indexOf('@') === -1) {
    ui.alert('E-mail TH inválido.');
    return;
  }
  if (emailTk && emailTk.indexOf('@') === -1) {
    ui.alert('E-mail TK inválido.');
    return;
  }

  // Gera segredo criptográfico único se ainda não existir
  if (!props.getProperty('SESSION_SECRET')) {
    props.setProperty('SESSION_SECRET', generateRandomHex_(32));
  }
  if (!props.getProperty('SESSION_VERSION')) {
    props.setProperty('SESSION_VERSION', '1');
  }

  props.setProperties({
    EMAIL_TH: emailTh,
    EMAIL_TK: emailTk,
    NAME_TH: currentNameTh,
    NAME_TK: currentNameTk
  });

  ensureAuxiliarySheets_();

  ui.alert(
    'Segurança configurada com sucesso!\n\n' +
    '• TH: ' + emailTh + '\n' +
    '• TK: ' + (emailTk || '(não informado ainda)') + '\n\n' +
    'Apenas esses e-mails receberão código de acesso ao app.\n' +
    'Lembre-se de também remover "Qualquer pessoa com o link" no botão Compartilhar do Google Sheets!'
  );
}

function menuPrepararAbas() {
  ensureAuxiliarySheets_();
  SpreadsheetApp.getUi().alert('Abas LANÇAMENTOS e METAS_APP verificadas e prontas!');
}

function menuRevogarSessoes() {
  const ui = SpreadsheetApp.getUi();
  const confirm = ui.alert(
    'Revogar todas as sessões?',
    'Todos os celulares conectados precisarão fazer login novamente com código por e-mail. Continuar?',
    ui.ButtonSet.YES_NO
  );
  if (confirm !== ui.Button.YES) return;

  const props = PropertiesService.getScriptProperties();
  const nextVer = String(Number(props.getProperty('SESSION_VERSION') || '1') + 1);
  props.setProperty('SESSION_VERSION', nextVer);
  props.setProperty('SESSION_SECRET', generateRandomHex_(32));
  ui.alert('Todas as sessões anteriores foram encerradas (versão ' + nextVer + ').');
}

function menuVerStatus() {
  const props = PropertiesService.getScriptProperties();
  const emailTh = props.getProperty('EMAIL_TH') || '(não configurado)';
  const emailTk = props.getProperty('EMAIL_TK') || '(não configurado)';
  const ver = props.getProperty('SESSION_VERSION') || '1';
  const hasSecret = props.getProperty('SESSION_SECRET') ? 'Ativo' : 'Pendente';
  SpreadsheetApp.getUi().alert(
    'Status de Segurança — Finanças TH & TK\n\n' +
    '• E-mail TH: ' + emailTh + '\n' +
    '• E-mail TK: ' + emailTk + '\n' +
    '• Assinatura HMAC: ' + hasSecret + '\n' +
    '• Versão de Sessão: ' + ver
  );
}

/* ============================================================================
 * ENDPOINTS HTTP (GET = health check, POST = API autenticada)
 * ============================================================================ */

function doGet(e) {
  return jsonOut_({
    ok: true,
    service: 'Financas THTK API',
    version: '1.0.0',
    spreadsheet: SpreadsheetApp.getActiveSpreadsheet().getName(),
    configured: Boolean(PropertiesService.getScriptProperties().getProperty('EMAIL_TH'))
  });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut_({ ok: false, error: 'Requisição vazia.' });
    }
    const body = JSON.parse(e.postData.contents);
    const action = String(body.action || '');

    // Ações públicas (apenas fluxo de login OTP com validação estrita de allowlist)
    if (action === 'ping') {
      return jsonOut_({
        ok: true,
        spreadsheet: SpreadsheetApp.getActiveSpreadsheet().getName(),
        serverTime: new Date().toISOString()
      });
    }
    if (action === 'request_otp') {
      return jsonOut_(handleRequestOtp_(body.email));
    }
    if (action === 'verify_otp') {
      return jsonOut_(handleVerifyOtp_(body.email, body.code));
    }

    // Todas as demais ações exigem token HMAC válido!
    const session = verifySessionToken_(body.token);
    if (!session) {
      return jsonOut_({ ok: false, code: 'UNAUTHORIZED', error: 'Sessão inválida ou expirada. Faça login novamente.' });
    }

    switch (action) {
      case 'get_snapshot':
        return jsonOut_({ ok: true, user: session, data: buildSnapshot_() });

      case 'update_cell':
        return jsonOut_(handleUpdateCell_(session, body));

      case 'add_transaction':
        return jsonOut_(handleAddTransaction_(session, body));

      case 'delete_transaction':
        return jsonOut_(handleDeleteTransaction_(session, body));

      case 'toggle_bill':
        return jsonOut_(handleToggleBill_(session, body));

      case 'set_venc_period':
        return jsonOut_(handleSetVencPeriod_(session, body));

      case 'save_goals':
        return jsonOut_(handleSaveGoals_(session, body));

      default:
        return jsonOut_({ ok: false, error: 'Ação desconhecida: ' + action });
    }
  } catch (err) {
    return jsonOut_({ ok: false, error: 'Erro interno: ' + err.message });
  }
}

/* ============================================================================
 * AUTENTICAÇÃO OTP + SESSÃO ASSINADA HMAC-SHA256
 * ============================================================================ */

function getAllowedUsers_() {
  const props = PropertiesService.getScriptProperties();
  const list = [];
  const emailTh = (props.getProperty('EMAIL_TH') || '').trim().toLowerCase();
  const emailTk = (props.getProperty('EMAIL_TK') || '').trim().toLowerCase();

  if (emailTh) {
    list.push({
      email: emailTh,
      role: 'TH',
      name: props.getProperty('NAME_TH') || 'Usuário TH'
    });
  }
  if (emailTk) {
    list.push({
      email: emailTk,
      role: 'TK',
      name: props.getProperty('NAME_TK') || 'Usuário TK'
    });
  }
  return list;
}

function findAllowedUser_(email) {
  const clean = String(email || '').trim().toLowerCase();
  const users = getAllowedUsers_();
  for (var i = 0; i < users.length; i++) {
    if (users[i].email === clean) return users[i];
  }
  return null;
}

function handleRequestOtp_(emailRaw) {
  const users = getAllowedUsers_();
  if (users.length === 0) {
    return {
      ok: false,
      error: 'O app ainda não foi configurado na planilha. Abra o Google Sheets → menu "💎 App Finanças THTK" → Configurar E-mails Autorizados.'
    };
  }

  const user = findAllowedUser_(emailRaw);
  if (!user) {
    // Resposta segura sem expor quais e-mails estão cadastrados
    return {
      ok: false,
      error: 'Este e-mail não está autorizado para acessar esta planilha.'
    };
  }

  const props = PropertiesService.getScriptProperties();
  const now = Date.now();
  const rateKey = 'OTP_RATE_' + user.role;
  const rateData = safeJsonParse_(props.getProperty(rateKey), { count: 0, start: now });

  if (now - rateData.start > CONFIG_SHEETS.RATE_WINDOW_MS) {
    rateData.count = 0;
    rateData.start = now;
  }
  if (rateData.count >= CONFIG_SHEETS.MAX_OTP_REQUESTS_WINDOW) {
    return { ok: false, error: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.' };
  }
  rateData.count += 1;
  props.setProperty(rateKey, JSON.stringify(rateData));

  // Gera código numérico de 6 dígitos
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const salt = generateRandomHex_(12);
  const hash = sha256Hex_(salt + ':' + code);

  props.setProperty('OTP_' + user.role, JSON.stringify({
    email: user.email,
    salt: salt,
    hash: hash,
    expiresAt: now + CONFIG_SHEETS.OTP_TTL_MS,
    attempts: 0
  }));

  const htmlBody =
    '<div style="font-family:Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">' +
      '<h2 style="margin:0 0 8px;color:#0f172a;">Finanças TH &amp; TK</h2>' +
      '<p style="color:#475569;margin:0 0 20px;">Olá, <strong>' + user.name + '</strong>! Use o código abaixo para entrar no seu app de finanças:</p>' +
      '<div style="background:#f1f5f9;border-radius:12px;padding:18px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#4f46e5;">' +
        code +
      '</div>' +
      '<p style="color:#64748b;font-size:13px;margin:18px 0 0;">Este código expira em 10 minutos e é de uso único. Se você não solicitou este acesso, ignore este e-mail.</p>' +
    '</div>';

  MailApp.sendEmail({
    to: user.email,
    subject: 'Código de acesso: ' + code + ' — Finanças TH & TK',
    body: 'Seu código de acesso ao app Finanças TH & TK é: ' + code + ' (válido por 10 minutos).',
    htmlBody: htmlBody
  });

  return {
    ok: true,
    message: 'Código de 6 dígitos enviado para ' + maskEmail_(user.email) + '.',
    role: user.role
  };
}

function handleVerifyOtp_(emailRaw, codeRaw) {
  const user = findAllowedUser_(emailRaw);
  if (!user) {
    return { ok: false, error: 'E-mail não autorizado.' };
  }

  const props = PropertiesService.getScriptProperties();
  const key = 'OTP_' + user.role;
  const record = safeJsonParse_(props.getProperty(key), null);

  if (!record || record.email !== user.email) {
    return { ok: false, error: 'Nenhum código ativo encontrado. Solicite um novo código.' };
  }
  if (Date.now() > record.expiresAt) {
    props.deleteProperty(key);
    return { ok: false, error: 'Código expirado. Solicite um novo código.' };
  }
  if (record.attempts >= CONFIG_SHEETS.MAX_OTP_ATTEMPTS) {
    props.deleteProperty(key);
    return { ok: false, error: 'Número máximo de tentativas atingido. Solicite um novo código.' };
  }

  const cleanCode = String(codeRaw || '').replace(/\D/g, '');
  const expected = sha256Hex_(record.salt + ':' + cleanCode);

  if (expected !== record.hash) {
    record.attempts += 1;
    props.setProperty(key, JSON.stringify(record));
    return { ok: false, error: 'Código incorreto. Verifique seu e-mail e tente novamente.' };
  }

  // Código válido — apaga OTP (uso único) e emite token assinado
  props.deleteProperty(key);
  const token = issueSessionToken_(user);

  return {
    ok: true,
    token: token,
    user: user,
    data: buildSnapshot_()
  };
}

function issueSessionToken_(user) {
  const props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SESSION_SECRET');
  if (!secret) {
    secret = generateRandomHex_(32);
    props.setProperty('SESSION_SECRET', secret);
  }
  const ver = props.getProperty('SESSION_VERSION') || '1';
  const payload = {
    email: user.email,
    role: user.role,
    name: user.name,
    ver: ver,
    iat: Date.now(),
    exp: Date.now() + CONFIG_SHEETS.SESSION_TTL_MS
  };
  const payloadB64 = base64UrlEncode_(JSON.stringify(payload));
  const sig = hmacSha256B64Url_(payloadB64, secret);
  return payloadB64 + '.' + sig;
}

function verifySessionToken_(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const props = PropertiesService.getScriptProperties();
  const secret = props.getProperty('SESSION_SECRET');
  if (!secret) return null;

  const expectedSig = hmacSha256B64Url_(parts[0], secret);
  if (!constantTimeEquals_(parts[1], expectedSig)) return null;

  const payload = safeJsonParse_(base64UrlDecode_(parts[0]), null);
  if (!payload || !payload.email || !payload.exp) return null;
  if (Date.now() > payload.exp) return null;

  const currentVer = props.getProperty('SESSION_VERSION') || '1';
  if (String(payload.ver) !== String(currentVer)) return null;

  const user = findAllowedUser_(payload.email);
  if (!user) return null;

  return user;
}

/* ============================================================================
 * LEITURA COMPLETA (SNAPSHOT SINCRONIZADO DA PLANILHA)
 * ============================================================================ */

function buildSnapshot_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const yearsData = {};

  for (var i = 0; i < CONFIG_SHEETS.YEARS.length; i++) {
    var yearName = CONFIG_SHEETS.YEARS[i];
    var sh = ss.getSheetByName(yearName);
    if (!sh) continue;
    yearsData[yearName] = readYearSheet_(sh, yearName);
  }

  return {
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    syncedAt: new Date().toISOString(),
    years: yearsData,
    vencFaturas: readVencFaturas_(ss),
    transactions: readRecentTransactions_(ss, 250),
    goals: readGoals_(ss)
  };
}

function readYearSheet_(sh, yearName) {
  // Lê A1:M44 de uma vez só (super rápido — 1 única chamada à API interna)
  const grid = sh.getRange('A1:M44').getValues();

  function extractRange(startRow, endRow) {
    const items = [];
    for (var r = startRow; r <= endRow; r++) {
      var rowArr = grid[r - 1];
      var label = String(rowArr[0] || '').trim();
      if (!label) continue;
      var values = [];
      for (var m = 0; m < 12; m++) {
        values.push(parseCellNumber_(rowArr[m + 1]));
      }
      items.push({ row: r, label: label, values: values });
    }
    return items;
  }

  return {
    year: yearName,
    entradas: extractRange(CONFIG_SHEETS.EDITABLE_RANGES.entradas.start, CONFIG_SHEETS.EDITABLE_RANGES.entradas.end),
    fixas: extractRange(CONFIG_SHEETS.EDITABLE_RANGES.fixas.start, CONFIG_SHEETS.EDITABLE_RANGES.fixas.end),
    cartoes: extractRange(CONFIG_SHEETS.EDITABLE_RANGES.cartoes.start, CONFIG_SHEETS.EDITABLE_RANGES.cartoes.end)
  };
}

function readVencFaturas_(ss) {
  const sh = ss.getSheetByName(CONFIG_SHEETS.VENC_SHEET);
  if (!sh) return { year: '2026', month: 'NOV', items: [] };

  const headerVals = sh.getRange('H1:H2').getValues();
  const year = String(headerVals[0][0] || '2026').trim();
  const month = String(headerVals[1][0] || 'AUTOMÁTICO').trim().toUpperCase();

  const rows = sh.getRange('A3:E18').getValues();
  const items = [];
  for (var i = 0; i < rows.length; i++) {
    var label = String(rows[i][0] || '').trim();
    if (!label) continue;
    var dueDay = parseCellNumber_(rows[i][1]);
    var paid = rows[i][2] === true || rows[i][2] === 1 || String(rows[i][2]).toUpperCase() === 'TRUE';
    var amount = parseCellNumber_(rows[i][3]);
    items.push({
      row: i + 3,
      label: label,
      dueDay: dueDay !== null ? Math.round(dueDay) : null,
      paid: paid,
      amount: amount !== null ? amount : 0
    });
  }

  return { year: year, month: month, items: items };
}

function readRecentTransactions_(ss, limit) {
  const sh = ss.getSheetByName(CONFIG_SHEETS.TX_SHEET);
  if (!sh) return [];
  const lastRow = sh.getLastRow();
  if (lastRow <= 1) return [];

  const startRow = Math.max(2, lastRow - limit + 1);
  const rows = sh.getRange(startRow, 1, lastRow - startRow + 1, 13).getValues();
  const list = [];

  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    if (!r[0]) continue;
    list.push({
      id: String(r[0]),
      timestamp: r[1] instanceof Date ? r[1].toISOString() : String(r[1]),
      role: String(r[2] || ''),
      email: String(r[3] || ''),
      year: String(r[4] || ''),
      monthIdx: CONFIG_SHEETS.MONTHS.indexOf(String(r[5] || '').toUpperCase()),
      monthLabel: String(r[5] || ''),
      group: String(r[6] || ''),
      category: String(r[7] || ''),
      sheetRow: Number(r[8]) || 0,
      mode: String(r[9] || 'add'),
      amount: parseCellNumber_(r[10]) || 0,
      newTotal: parseCellNumber_(r[11]) || 0,
      description: String(r[12] || '')
    });
  }
  return list;
}

function readGoals_(ss) {
  const sh = ss.getSheetByName(CONFIG_SHEETS.GOALS_SHEET);
  if (!sh || sh.getLastRow() < 2) return {};
  const raw = sh.getRange('A2').getValue();
  return safeJsonParse_(String(raw || '{}'), {});
}

/* ============================================================================
 * ESCRITA SEGURA NA PLANILHA (COM LOCK E PROTEÇÃO DE FÓRMULAS)
 * ============================================================================ */

function isEditableRow_(rowNum) {
  const r = Number(rowNum);
  const ranges = CONFIG_SHEETS.EDITABLE_RANGES;
  return (
    (r >= ranges.entradas.start && r <= ranges.entradas.end) ||
    (r >= ranges.fixas.start && r <= ranges.fixas.end) ||
    (r >= ranges.cartoes.start && r <= ranges.cartoes.end)
  );
}

function detectGroupByRow_(rowNum) {
  const r = Number(rowNum);
  const ranges = CONFIG_SHEETS.EDITABLE_RANGES;
  if (r >= ranges.entradas.start && r <= ranges.entradas.end) return 'entradas';
  if (r >= ranges.fixas.start && r <= ranges.fixas.end) return 'fixas';
  if (r >= ranges.cartoes.start && r <= ranges.cartoes.end) return 'cartoes';
  return null;
}

function handleUpdateCell_(session, body) {
  return handleAddTransaction_(session, {
    year: body.year,
    monthIdx: body.monthIdx,
    row: body.row,
    amount: body.value,
    mode: 'set',
    description: body.description || 'Ajuste direto na planilha pelo app'
  });
}

function handleAddTransaction_(session, body) {
  const year = String(body.year || '');
  const monthIdx = Number(body.monthIdx);
  const row = Number(body.row);
  const amount = Number(body.amount);
  const mode = body.mode === 'set' ? 'set' : 'add';
  const description = String(body.description || '').trim().slice(0, 140);

  if (CONFIG_SHEETS.YEARS.indexOf(year) === -1) {
    return { ok: false, error: 'Ano inválido: ' + year };
  }
  if (!Number.isInteger(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return { ok: false, error: 'Mês inválido.' };
  }
  if (!isEditableRow_(row)) {
    return { ok: false, error: 'Linha protegida (fórmula). Edição bloqueada por segurança.' };
  }
  if (!isFinite(amount) || amount < 0) {
    return { ok: false, error: 'Valor inválido.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(year);
    if (!sh) return { ok: false, error: 'Aba "' + year + '" não encontrada.' };

    const col = monthIdx + 2; // B=2 .. M=13
    const cell = sh.getRange(row, col);
    const current = parseCellNumber_(cell.getValue()) || 0;
    const category = String(sh.getRange(row, 1).getValue() || '').trim();
    const group = detectGroupByRow_(row);

    const newVal = mode === 'add'
      ? Math.round((current + amount) * 100) / 100
      : Math.round(amount * 100) / 100;

    // Atualiza APENAS o valor numérico da célula (mantendo toda a formatação e fórmulas!)
    cell.setValue(newVal);

    // Registra no histórico LANÇAMENTOS
    ensureAuxiliarySheets_();
    const txSheet = ss.getSheetByName(CONFIG_SHEETS.TX_SHEET);
    const txId = 'TX-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMddHHmmss') + '-' + Math.floor(100 + Math.random() * 900);
    txSheet.appendRow([
      txId,
      new Date(),
      session.role,
      session.email,
      year,
      CONFIG_SHEETS.MONTHS[monthIdx],
      group,
      category,
      row,
      mode,
      Math.round(amount * 100) / 100,
      newVal,
      description || (mode === 'add' ? 'Lançamento rápido' : 'Atualização mensal')
    ]);

    SpreadsheetApp.flush();
    return {
      ok: true,
      txId: txId,
      newValue: newVal,
      data: buildSnapshot_()
    };
  } finally {
    lock.releaseLock();
  }
}

function handleDeleteTransaction_(session, body) {
  const txId = String(body.txId || '').trim();
  const revertCell = body.revertCell !== false;
  if (!txId) return { ok: false, error: 'ID do lançamento não informado.' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const txSheet = ss.getSheetByName(CONFIG_SHEETS.TX_SHEET);
    if (!txSheet || txSheet.getLastRow() <= 1) {
      return { ok: false, error: 'Lançamento não encontrado.' };
    }

    const data = txSheet.getRange(2, 1, txSheet.getLastRow() - 1, 13).getValues();
    var targetIdx = -1;
    for (var i = 0; i < data.length; i++) {
      if (String(data[i][0]) === txId) {
        targetIdx = i;
        break;
      }
    }
    if (targetIdx === -1) return { ok: false, error: 'Lançamento não encontrado.' };

    const rec = data[targetIdx];
    const year = String(rec[4]);
    const monthIdx = CONFIG_SHEETS.MONTHS.indexOf(String(rec[5]).toUpperCase());
    const sheetRow = Number(rec[8]);
    const mode = String(rec[9]);
    const amount = parseCellNumber_(rec[10]) || 0;

    // Se foi um lançamento aditivo ("add"), estorna automaticamente da célula
    if (revertCell && mode === 'add' && isEditableRow_(sheetRow) && monthIdx >= 0) {
      const yearSh = ss.getSheetByName(year);
      if (yearSh) {
        const cell = yearSh.getRange(sheetRow, monthIdx + 2);
        const cur = parseCellNumber_(cell.getValue()) || 0;
        cell.setValue(Math.max(0, Math.round((cur - amount) * 100) / 100));
      }
    }

    txSheet.deleteRow(targetIdx + 2);
    SpreadsheetApp.flush();
    return { ok: true, data: buildSnapshot_() };
  } finally {
    lock.releaseLock();
  }
}

function handleToggleBill_(session, body) {
  const billRow = Number(body.row);
  const paid = Boolean(body.paid);
  if (!Number.isInteger(billRow) || billRow < 3 || billRow > 18) {
    return { ok: false, error: 'Linha de fatura inválida.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG_SHEETS.VENC_SHEET);
    if (!sh) return { ok: false, error: 'Aba VENC FATURAS não encontrada.' };
    sh.getRange(billRow, 3).setValue(paid);
    SpreadsheetApp.flush();
    return { ok: true, data: buildSnapshot_() };
  } finally {
    lock.releaseLock();
  }
}

function handleSetVencPeriod_(session, body) {
  const year = String(body.year || '2026');
  const month = String(body.month || 'AUTOMÁTICO').toUpperCase();
  if (CONFIG_SHEETS.YEARS.indexOf(year) === -1) {
    return { ok: false, error: 'Ano inválido.' };
  }
  if (month !== 'AUTOMÁTICO' && CONFIG_SHEETS.MONTHS.indexOf(month) === -1) {
    return { ok: false, error: 'Mês inválido.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG_SHEETS.VENC_SHEET);
    if (!sh) return { ok: false, error: 'Aba VENC FATURAS não encontrada.' };
    sh.getRange('H1').setValue(Number(year));
    sh.getRange('H2').setValue(month);
    SpreadsheetApp.flush();
    return { ok: true, data: buildSnapshot_() };
  } finally {
    lock.releaseLock();
  }
}

function handleSaveGoals_(session, body) {
  const goals = body.goals;
  if (!goals || typeof goals !== 'object') {
    return { ok: false, error: 'Objeto de metas inválido.' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureAuxiliarySheets_();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG_SHEETS.GOALS_SHEET);
    sh.getRange('A2').setValue(JSON.stringify(goals));
    sh.getRange('B2').setValue(new Date());
    sh.getRange('C2').setValue(session.role);
    SpreadsheetApp.flush();
    return { ok: true, data: buildSnapshot_() };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * CRIAÇÃO AUTOMÁTICA DAS ABAS AUXILIARES (SEM ALTERAR AS ABAS ORIGINAIS)
 * ============================================================================ */

function ensureAuxiliarySheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  var txSheet = ss.getSheetByName(CONFIG_SHEETS.TX_SHEET);
  if (!txSheet) {
    txSheet = ss.insertSheet(CONFIG_SHEETS.TX_SHEET);
    const headers = [[
      'ID', 'DATA_HORA', 'USUARIO', 'EMAIL', 'ANO', 'MES',
      'GRUPO', 'CATEGORIA', 'LINHA_SHEET', 'MODO', 'VALOR_LANCADO',
      'TOTAL_CELULA', 'DESCRICAO'
    ]];
    txSheet.getRange(1, 1, 1, 13).setValues(headers)
      .setFontWeight('bold')
      .setBackground('#1e293b')
      .setFontColor('#ffffff');
    txSheet.setFrozenRows(1);
  }

  var goalsSheet = ss.getSheetByName(CONFIG_SHEETS.GOALS_SHEET);
  if (!goalsSheet) {
    goalsSheet = ss.insertSheet(CONFIG_SHEETS.GOALS_SHEET);
    goalsSheet.getRange('A1:C1').setValues([['METAS_JSON', 'ATUALIZADO_EM', 'ATUALIZADO_POR']])
      .setFontWeight('bold')
      .setBackground('#1e293b')
      .setFontColor('#ffffff');
    goalsSheet.getRange('A2').setValue('{}');
    goalsSheet.setFrozenRows(1);
  }
}

/* ============================================================================
 * UTILITÁRIOS SEGUROS E PARSING
 * ============================================================================ */

function parseCellNumber_(val) {
  if (val === '' || val === null || val === undefined) return null;
  if (typeof val === 'number') {
    return isFinite(val) ? Math.round(val * 100) / 100 : null;
  }
  var s = String(val).trim();
  if (!s || s.charAt(0) === '#') return null;
  if (s.indexOf('R$') !== -1 || s.indexOf(',') !== -1) {
    s = s.replace(/R\$/g, '').replace(/\s+/g, '').replace(/\./g, '').replace(',', '.');
  }
  var n = Number(s);
  return isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function safeJsonParse_(str, fallback) {
  try { return JSON.parse(str); } catch (e) { return fallback; }
}

function maskEmail_(email) {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const name = parts[0];
  const visible = name.length <= 2 ? name[0] : name.slice(0, 2);
  return visible + '***@' + parts[1];
}

function generateRandomHex_(bytesLen) {
  var hex = '';
  for (var i = 0; i < bytesLen; i++) {
    hex += ('0' + Math.floor(Math.random() * 256).toString(16)).slice(-2);
  }
  return hex;
}

function sha256Hex_(input) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return raw.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function hmacSha256B64Url_(message, secret) {
  const sigBytes = Utilities.computeHmacSha256Signature(message, secret);
  return Utilities.base64EncodeWebSafe(sigBytes).replace(/=+$/, '');
}

function base64UrlEncode_(str) {
  return Utilities.base64EncodeWebSafe(Utilities.newBlob(str).getBytes()).replace(/=+$/, '');
}

function base64UrlDecode_(b64) {
  const bytes = Utilities.base64DecodeWebSafe(b64);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function constantTimeEquals_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

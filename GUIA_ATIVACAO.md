# 🚀 Guia Completo de Ativação — Finanças TH & TK (GitHub Pages + Google Sheets)

Este guia coloca seu aplicativo **100% online e gratuito no GitHub Pages** (sem gastar créditos de build ao atualizar!), com **sincronização bidirecional** com a sua planilha Google Sheets e acesso exclusivo para vocês dois.

> **Privacidade garantida no GitHub público:** nenhum dado real da sua planilha, nenhum e-mail e nenhuma senha existem nos arquivos deste projeto. O repositório contém apenas a interface vazia (com números fictícios no Modo Prévia). Seus números reais só são carregados após login com código de 6 dígitos enviado para um dos 2 e-mails autorizados no Google Apps Script.

---

## 🔒 Passo 1: Trancar a Segurança da Planilha no Google Drive

1. Abra sua planilha financeira no Google Sheets.
2. Clique no botão azul **Compartilhar** (canto superior direito).
3. Em **Acesso geral**, troque de **"Qualquer pessoa com o link"** para **"Restrito"**.
4. Em **Adicionar pessoas**, deixe **somente** o seu e-mail e o e-mail da sua esposa como **Editores**.
5. Salve.

---

## ⚙️ Passo 2: Instalar o Backend Seguro na Planilha (Google Apps Script)

1. Dentro da sua planilha Google Sheets, clique no menu superior:
   **Extensões → Apps Script**.
2. Apague qualquer código que estiver em `Código.gs`.
3. Copie **todo o conteúdo** do arquivo `apps-script/Code.gs` deste projeto e cole lá.
4. Salve (`Ctrl + S`) e dê o nome `Financas THTK API`.
5. Volte na aba da planilha e **recarregue a página (`F5`)**.
6. Aguarde 3 segundos: aparecerá o menu **`💎 App Finanças THTK`** no topo da planilha.
7. Clique em **`💎 App Finanças THTK` → `⚙️ Configurar E-mails Autorizados (TH e TK)`**:
   - Na primeira vez, clique em *Revisar permissões → sua conta → Avançado → Acessar Financas THTK API → Permitir*.
   - Informe o **e-mail TH** e clique em OK.
   - Informe o **e-mail TK (esposa)** e clique em OK.
   - O script cria automaticamente a assinatura criptográfica HMAC e prepara as abas **`LANÇAMENTOS`** e **`METAS_APP`** (sem alterar nenhuma fórmula existente!).

---

## 🌐 Passo 3: Publicar a API Privada do Apps Script

1. Volte na aba do **Apps Script**.
2. Clique em **Implantar → Nova implantação**.
3. Clique na engrenagem ao lado de "Selecionar tipo" e escolha **App da Web**.
4. Configure assim:
   - **Descrição**: `API Segura v1`
   - **Executar como**: `Eu`
   - **Quem pode acessar**: `Qualquer pessoa`
   > **Por que é seguro?** O código de `Code.gs` bloqueia qualquer requisição sem token HMAC assinado ou de um e-mail fora da sua lista de 2 pessoas.
5. Clique em **Implantar** e **copie a URL gerada** (termina em `/exec`).

---

## 🐙 Passo 4: Publicar Grátis no GitHub Pages (sem precisar instalar Git!)

Você pode subir os arquivos direto pelo navegador, de graça e atualizar quantas vezes quiser sem limite de créditos:

1. Acesse [github.com](https://github.com/) e faça login na sua conta.
2. Clique no botão **`+`** (topo direito) → **New repository**.
   - **Repository name**: `financas-thtk` (ou outro nome curto de sua preferência)
   - **Visibility**: **Public** *(obrigatório no plano gratuito do GitHub Pages — e seguro porque seus dados reais NÃO estão nos arquivos!)*
   - Marque **Add a README file** (opcional) e clique em **Create repository**.
3. Dentro do repositório criado, clique em **Add file → Upload files**.
4. Abra a pasta `C:\Users\designer\.gemini\antigravity\scratch\financas-thtk-pwa` no Windows Explorer e arraste **todos os arquivos e pastas** (`index.html`, `manifest.webmanifest`, `sw.js`, `.nojekyll`, `css/`, `js/`, `icons/`) para dentro da tela do GitHub.
   *(Você não precisa subir a pasta `apps-script` nem este arquivo `GUIA_ATIVACAO.md`, mas mesmo se subir não há nenhum dado pessoal neles.)*
5. Clique em **Commit changes**.
6. Agora ative o GitHub Pages:
   - Clique na aba **Settings** (Configurações do repositório).
   - No menu esquerdo, clique em **Pages**.
   - Em **Build and deployment → Branch**, selecione **`main`** e a pasta **`/ (root)`**, e clique em **Save**.
7. Aguarde ~1 minuto e recarregue a página **Settings → Pages**: aparecerá o seu link oficial HTTPS:
   `https://<seu-usuario>.github.io/financas-thtk/`

> **Como atualizar no futuro (custo zero!):** sempre que quiser alterar algo no app, basta subir o arquivo atualizado em **Add file → Upload files** no GitHub (ou via GitHub Desktop). Em ~30 segundos o GitHub Pages publica automaticamente sem gastar nenhum crédito.

---

## 📱 Passo 5: Conectar no Celular (Você e Sua Esposa) e Instalar como App (PWA)

Faça isso nos dois celulares:

1. Abra **`https://<seu-usuario>.github.io/financas-thtk/`** no Chrome (Android) ou Safari (iPhone).
2. Toque em **Conectar** (topo direito) ou em **Conectar Minha Planilha**.
3. Cole a **URL `/exec`** copiada no Passo 3.
4. Digite o **seu e-mail autorizado** (você digita o seu; sua esposa digita o dela).
5. Toque em **✉️ Enviar Código de 6 Dígitos por E-mail**.
6. Digite o código recebido no e-mail e toque em **Confirmar e Conectar**.
   - A sessão dura **30 dias** no celular (e você pode ativar também um **PIN local de 4 dígitos** na mesma tela).
   - Se perder um celular, vá na planilha → **`💎 App Finanças THTK` → `🔐 Revogar Todas as Sessões`** para desconectar tudo na hora.

### Instalar como ícone na tela inicial:
- **Android (Chrome)**: Menu `⋮` → **Instalar aplicativo** (ou **Adicionar à tela inicial**).
- **iPhone (Safari)**: Botão **Compartilhar** → **Adicionar à Tela de Início**.

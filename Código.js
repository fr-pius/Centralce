
/*
 * CENTRAL DE FEEDBACK DO MOSTEIRO
 * Painel administrativo privado
 */

const SPREADSHEET_ID = "1MULLLzuk9pyLwjyBoRZ6iFje46SzjBpqbaJATw_Arzk";
const ABA_FEEDBACK = "Feedback_Central";

/*
 * A implantação é restrita ao domínio institucional.
 * As operações administrativas sensíveis aplicam verificações
 * adicionais no servidor, conforme o módulo.
 */

function doGet(e) {
  const modulo = e && e.parameter ? e.parameter.module : "";

  // O módulo é servido separadamente para ser incorporado
  // na área de trabalho da interface principal.
  if (modulo === "feedback") {
    return HtmlService
      .createHtmlOutputFromFile("Feedback")
      .setTitle("Feedback · Centralce")
      .addMetaTag("viewport", "width=device-width, initial-scale=1")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  return HtmlService
    .createTemplateFromFile("Painel")
    .evaluate()
    .setTitle("Centralce · Mosteiro da Santa Cruz")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}


/**
 * Consulta os comentários registrados.
 */
function obterFeedbacks() {
  const planilha = SpreadsheetApp.openById(SPREADSHEET_ID);
  const aba = planilha.getSheetByName(ABA_FEEDBACK);

  if (!aba || aba.getLastRow() < 2) {
    return [];
  }

  const dados = aba.getRange(
    2, 1, aba.getLastRow() - 1, 7
  ).getValues();

  return dados.reverse().map(linha => ({
    data: linha[0] instanceof Date
      ? Utilities.formatDate(
          linha[0],
          Session.getScriptTimeZone(),
          "dd/MM/yyyy HH:mm"
        )
      : String(linha[0]),

    id: String(linha[1]),
    origem: String(linha[2]),
    pagina: String(linha[3]),
    comentario: String(linha[4]),
    situacao: String(linha[5]),
    observacoes: String(linha[6])
  }));
}


/**
 * Atualiza a situação e as observações.
 */
function atualizarFeedback(id, situacao, observacoes) {
  const situacoesPermitidas = [
    "Recebido",
    "Em análise",
    "Atendido",
    "Arquivado"
  ];

  if (!situacoesPermitidas.includes(situacao)) {
    throw new Error("Situação inválida.");
  }

  const planilha = SpreadsheetApp.openById(SPREADSHEET_ID);
  const aba = planilha.getSheetByName(ABA_FEEDBACK);

  if (!aba || aba.getLastRow() < 2) {
    throw new Error("Nenhum feedback encontrado.");
  }

  const dados = aba.getRange(
    2, 1, aba.getLastRow() - 1, 7
  ).getValues();

  for (let i = 0; i < dados.length; i++) {
    if (String(dados[i][1]) === String(id)) {
      aba.getRange(i + 2, 6).setValue(situacao);
      aba.getRange(i + 2, 7).setValue(
        String(observacoes || "").slice(0, 2000)
      );

      return true;
    }
  }

  throw new Error("Feedback não encontrado.");
}


/* =========================================================
 * EDITORA — conteúdo institucional compartilhado
 * ========================================================= */

const EDITORA_CONFIG = {
  ABA: "Editora",
  EMAIL_EDITOR: "hospedaria@mosteirodasantacruz.org.br",
  CONTEUDO_INICIAL: "<h2>Bem-vindo à Editora</h2><p>Este espaço está preparado para publicar conteúdos institucionais. O responsável pela Hospedaria poderá editar e atualizar esta página diretamente pela Centralce.</p>"
};

/**
 * Inclui arquivos HTML parciais nos templates da Centralce.
 */
function include(nomeArquivo) {
  return HtmlService.createHtmlOutputFromFile(nomeArquivo).getContent();
}

/**
 * Obtém ou cria a aba de conteúdo da Editora.
 */
function obterAbaEditora_() {
  const planilha = SpreadsheetApp.openById(SPREADSHEET_ID);
  let aba = planilha.getSheetByName(EDITORA_CONFIG.ABA);

  if (!aba) {
    aba = planilha.insertSheet(EDITORA_CONFIG.ABA);
    aba.getRange(1, 1, 1, 4).setValues([[
      "Conteúdo HTML",
      "Atualizado em",
      "Atualizado por",
      "Versão"
    ]]);
    aba.getRange(2, 1, 1, 4).setValues([[
      EDITORA_CONFIG.CONTEUDO_INICIAL,
      new Date(),
      "Sistema",
      1
    ]]);
    aba.setFrozenRows(1);
  }

  return aba;
}

/**
 * Identifica o usuário pela sessão Google, seguindo o padrão do Nexus.
 * A autorização é sempre repetida no servidor antes de gravar.
 */
function exigirPermissaoEditora_() {
  const email = String(Session.getActiveUser().getEmail() || "")
    .trim()
    .toLowerCase();

  if (!email) {
    throw new Error("Não foi possível identificar sua conta Google. Entre com a conta institucional autorizada.");
  }

  if (email !== EDITORA_CONFIG.EMAIL_EDITOR) {
    throw new Error("Acesso negado. Somente a conta da Hospedaria pode editar e publicar conteúdos.");
  }

  return email;
}

/**
 * Retorna o conteúdo publicado e informa se a conta atual pode editá-lo.
 * A leitura é permitida aos usuários que conseguem acessar a Centralce.
 */
function obterDadosEditora() {
  const aba = obterAbaEditora_();
  const linha = aba.getLastRow() >= 2
    ? aba.getRange(2, 1, 1, 4).getValues()[0]
    : [EDITORA_CONFIG.CONTEUDO_INICIAL, "", "Sistema", 1];

  const email = String(Session.getActiveUser().getEmail() || "")
    .trim()
    .toLowerCase();

  return {
    html: sanitizarHtmlEditora_(String(linha[0] || EDITORA_CONFIG.CONTEUDO_INICIAL)),
    atualizadoEm: linha[1] instanceof Date
      ? Utilities.formatDate(linha[1], Session.getScriptTimeZone(), "dd/MM/yyyy 'às' HH:mm")
      : "",
    atualizadoPor: String(linha[2] || "Sistema"),
    versao: Number(linha[3] || 1),
    podeEditar: email === EDITORA_CONFIG.EMAIL_EDITOR
  };
}

/**
 * Salva e publica o conteúdo da Editora.
 * O HTML é sanitizado no servidor antes de ser armazenado.
 */
function salvarConteudoEditora(htmlInformado) {
  const email = exigirPermissaoEditora_();
  const html = sanitizarHtmlEditora_(String(htmlInformado || ""));

  if (!html.trim()) {
    throw new Error("O conteúdo não pode ficar vazio.");
  }
  if (html.length > 50000) {
    throw new Error("O conteúdo ultrapassa o limite de 50 mil caracteres.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const aba = obterAbaEditora_();
    const atual = aba.getLastRow() >= 2
      ? Number(aba.getRange(2, 4).getValue() || 0)
      : 0;
    const versao = atual + 1;

    aba.getRange(2, 1, 1, 4).setValues([[
      html,
      new Date(),
      email,
      versao
    ]]);
    SpreadsheetApp.flush();

    return {
      ok: true,
      html: html,
      atualizadoEm: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy 'às' HH:mm"),
      atualizadoPor: "Hospedaria",
      versao: versao
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Permite somente marcação textual segura. Remove scripts, estilos,
 * iframes, objetos, SVG e atributos arbitrários antes de publicar.
 */
function sanitizarHtmlEditora_(html) {
  let seguro = String(html || "");

  seguro = seguro.replace(/<!--[\s\S]*?-->/g, "");
  seguro = seguro.replace(/<(script|style|iframe|object|embed|svg|math|template)[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  seguro = seguro.replace(/<(script|style|iframe|object|embed|svg|math|template)\b[^>]*\/?\s*>/gi, "");

  const permitidas = ["p", "br", "strong", "b", "em", "i", "u", "h1", "h2", "h3", "ul", "ol", "li", "blockquote", "hr", "a"];

  seguro = seguro.replace(/<\/?([a-z0-9-]+)\b([^>]*)>/gi, function(tagCompleta, nome, atributos) {
    const tag = String(nome).toLowerCase();
    const fechamento = /^<\s*\//.test(tagCompleta);

    if (!permitidas.includes(tag)) return "";
    if (tag === "br" || tag === "hr") return fechamento ? "" : "<" + tag + ">";

    if (tag === "a" && !fechamento) {
      const hrefMatch = String(atributos || "").match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const href = hrefMatch ? String(hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || "").trim() : "";
      if (/^(https?:\/\/|mailto:)/i.test(href)) {
        const hrefSeguro = href.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
        return '<a href="' + hrefSeguro + '" rel="noopener noreferrer" target="_blank">';
      }
      return "<a>";
    }

    return fechamento ? "</" + tag + ">" : "<" + tag + ">";
  });

  return seguro.trim();
}

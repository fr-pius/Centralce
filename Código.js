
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
  if (modulo === "kidszone") {
    try {
      exigirAcessoKidsZone_();
    } catch (erro) {
      const mensagem = String(erro && erro.message ? erro.message : "Acesso não autorizado.")
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return HtmlService.createHtmlOutput(
        '<!doctype html><html lang="pt-BR"><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<body style="margin:0;padding:40px 22px;background:#0b131c;color:#e5f1f5;font:14px system-ui,sans-serif">' +
        '<main style="max-width:620px;margin:8vh auto;padding:28px;border:1px solid #294354;border-radius:12px;background:#111f2b">' +
        '<p style="color:#71d7ef;letter-spacing:2px;font-size:11px">CENTRALCE · KIDS ZONE</p>' +
        '<h1 style="font-size:22px;font-weight:500">Não foi possível abrir o módulo</h1>' +
        '<p style="line-height:1.7;color:#b7c9d2">' + mensagem + '</p>' +
        '<p style="font-size:12px;color:#91aab8">Confirme que está conectado à conta institucional autorizada da Hospedaria.</p>' +
        '</main></body></html>'
      ).setTitle("Acesso ao Kids Zone")
       .addMetaTag("viewport", "width=device-width, initial-scale=1")
       .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    }
    return HtmlService.createHtmlOutputFromFile("KidsZone")
      .setTitle("Kids Zone · Centralce")
      .addMetaTag("viewport", "width=device-width, initial-scale=1")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  if (modulo === "administracao") {
    try {
      exigirAdminCentralce_();
      return HtmlService.createHtmlOutputFromFile("AdminPermissoes")
        .setTitle("Permissões · Centralce")
        .addMetaTag("viewport", "width=device-width, initial-scale=1")
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    } catch (erro) {
      return HtmlService.createHtmlOutput("<p style='font:16px system-ui;padding:30px'>Acesso restrito à Hospedaria.</p>");
    }
  }

  if (modulo === "feedback") {
    return HtmlService
      .createHtmlOutputFromFile("Feedback")
      .setTitle("Feedback · Centralce")
      .addMetaTag("viewport", "width=device-width, initial-scale=1")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  const template = HtmlService.createTemplateFromFile("Painel");
  template.webAppUrl = ScriptApp.getService().getUrl();
  template.kidsZonePodeAcessar = temPermissaoCentralce_("kidszone", "visualizar");
  template.administrador = emailCentralce_() === CENTRALCE_PERMISSOES.ADMIN;
  template.ordemMenu = obterOrdemMenuCentralce_();
  return template.evaluate()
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

  if (!temPermissaoCentralce_("editora", "editar", email)) {
    throw new Error("Acesso negado. Sua conta possui somente permissão de visualização na Editora.");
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

  const email = exigirPermissaoCentralce_("editora", "visualizar");

  return {
    html: sanitizarHtmlEditora_(String(linha[0] || EDITORA_CONFIG.CONTEUDO_INICIAL)),
    atualizadoEm: linha[1] instanceof Date
      ? Utilities.formatDate(linha[1], Session.getScriptTimeZone(), "dd/MM/yyyy 'às' HH:mm")
      : "",
    atualizadoPor: String(linha[2] || "Sistema"),
    versao: Number(linha[3] || 1),
    podeEditar: temPermissaoCentralce_("editora", "editar", email)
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


/* =========================================================
 * EDITORA — PLANO DE VENDAS (conteúdo separado)
 * ========================================================= */

const PLANO_VENDAS_INICIAL = "<h1>Plano de Vendas</h1>\n<p><em>Estudo de mercado para orientar a formação do catálogo da Editora do Mosteiro.</em></p>\n<p><strong>Base desta análise:</strong> pesquisa reunida em 8 de dezembro de 2026, intitulada “Pequenos livros católicos mais vendidos no Brasil em 2025”. Os dados e interpretações abaixo foram organizados a partir do documento de pesquisa anexado. As cifras e classificações são reproduzidas como constavam naquele levantamento, sem nova auditoria independente nesta publicação.</p>\n<hr>\n<h2>1. Oportunidade de mercado</h2>\n<p>O levantamento nacional atribuído à Câmara Brasileira do Livro (CBL), ao Sindicato Nacional dos Editores de Livros (SNEL) e à NielsenIQ BookData apresenta um mercado religioso expressivo no Brasil:</p>\n<ul>\n<li><strong>55 milhões</strong> de exemplares vendidos no mercado religioso;</li>\n<li><strong>R$ 781,7 milhões</strong> de faturamento;</li>\n<li><strong>crescimento de 3,2%</strong> nas vendas em exemplares;</li>\n<li><strong>5.621 títulos</strong> produzidos pelas editoras religiosas.</li>\n</ul>\n<p>Um dado especialmente relevante para o Mosteiro é a participação de <strong>18,1% de igrejas e templos</strong> na distribuição dos exemplares vendidos. Isso indica que a Editora não precisa depender exclusivamente de livrarias e comércio eletrônico: paróquias, mosteiros, comunidades religiosas e lojas de artigos católicos também podem constituir canais de distribuição.</p>\n<h2>2. Exemplos de livros com desempenho ou visibilidade comercial</h2>\n<p>O levantamento destacou os seguintes títulos de até 200 páginas:</p>\n<ul>\n<li><strong>Pílulas de fé e sabedoria</strong> — Padre Marcelo Rossi, Planeta. 7.612 exemplares; 128 páginas; formato 11 × 18 cm; lançamento em 2025. Reúne versículos bíblicos e mensagens de inspiração e meditação.</li>\n<li><strong>Batismo no Espírito (Saúde Mental)</strong> — Padre Marcelo Rossi, Planeta. 3.020 exemplares; 160 páginas. Relaciona fé e espiritualidade com sofrimento emocional e dificuldades concretas da vida.</li>\n<li><strong>Tratado da verdadeira devoção à Santíssima Virgem</strong> — São Luís Maria Grignion de Montfort, Vozes de Bolso. 2.340 exemplares; 200 páginas. Exemplo de obra clássica de espiritualidade mariana em edição compacta.</li>\n<li><strong>Maria, Mais Forte que o Mal</strong> — Padre Reginaldo Manzotti, Petra. 176 páginas; lançamento em 2025; reúne 30 orações marianas. Alcançou a 9ª posição na lista de 20 lançamentos mais vendidos de 2025 publicada pela Folha de S.Paulo.</li>\n<li><strong>A Esperança Não Decepciona</strong> — Centro Bíblico Paulus, Paulus. 32 páginas; quatro encontros de leitura, reflexão e oração sobre a Carta aos Romanos. Ficou na 15ª posição do ranking de lançamentos mais vendidos de 2025 da Folha.</li>\n</ul>\n<blockquote><p><strong>Nota metodológica:</strong> os números de exemplares dos três primeiros títulos foram atribuídos às páginas anuais do PublishNews/Nielsen para editoras ou selos específicos. As posições de “Maria, Mais Forte que o Mal” e “A Esperança Não Decepciona” vêm do ranking de lançamentos da Folha. São métricas diferentes e não devem ser tratadas como uma única classificação nacional.</p></blockquote>\n<h2>3. Linhas editoriais promissoras</h2>\n<ul>\n<li><strong>Meditações breves:</strong> pensamentos, versículos e pequenas reflexões para a vida cotidiana.</li>\n<li><strong>Espiritualidade mariana:</strong> tratados, consagração, orações e meditações marianas.</li>\n<li><strong>Orações e devoções:</strong> devocionários, orações por necessidades concretas e preparação para a Santa Missa.</li>\n<li><strong>Espiritualidade aplicada:</strong> obras que relacionem a vida espiritual às dificuldades e deveres cotidianos.</li>\n<li><strong>Subsídios bíblicos:</strong> pequenos roteiros de leitura, reflexão e oração.</li>\n</ul>\n<p>A combinação que parece especialmente promissora é a de <strong>conteúdo espiritual tradicional, apresentado em formato pequeno, com linguagem acessível e preço popular</strong>.</p>\n<h2>4. Catálogo que merece ser estudado</h2>\n<h3>Pequena biblioteca de espiritualidade beneditina</h3>\n<ul>\n<li>A Regra de São Bento explicada ao fiel;</li>\n<li>Os instrumentos das boas obras;</li>\n<li>A humildade segundo São Bento;</li>\n<li>O silêncio e a vida interior;</li>\n<li>A oração na tradição beneditina.</li>\n</ul>\n<p><strong>Extensão sugerida:</strong> 64 a 128 páginas.</p>\n<h3>Pequenos devocionários</h3>\n<ul>\n<li>Orações para cada dia da semana;</li>\n<li>O Rosário meditado;</li>\n<li>Orações pelos falecidos;</li>\n<li>Devoção a São José;</li>\n<li>Preparação para a Santa Missa.</li>\n</ul>\n<p><strong>Extensão sugerida:</strong> 32 a 96 páginas.</p>\n<h3>Clássicos católicos em edições populares</h3>\n<ul>\n<li>Imitação de Cristo;</li>\n<li>A Prática da Presença de Deus;</li>\n<li>Filoteia;</li>\n<li>Introdução à Vida Devota;</li>\n<li>Tratados de espiritualidade dos Padres da Igreja.</li>\n</ul>\n<p><strong>Extensão sugerida:</strong> 96 a 200 páginas, quando possível, mediante seleção ou adaptação editorial legítima. É necessário verificar separadamente a situação jurídica do texto, da tradução e da edição utilizada.</p>\n<h3>Meditações para o cotidiano</h3>\n<ul>\n<li>Um pensamento de São Bento por dia;</li>\n<li>30 dias de preparação espiritual;</li>\n<li>Pequenas meditações sobre as virtudes;</li>\n<li>Como viver o domingo;</li>\n<li>A santificação das pequenas tarefas.</li>\n</ul>\n<p><strong>Extensão sugerida:</strong> 96 a 160 páginas.</p>\n<h2>5. Proposta comercial inicial</h2>\n<h3>Biblioteca Espiritual do Mosteiro</h3>\n<p>A recomendação é começar com uma coleção de livros pequenos, visualmente padronizados e capaz de crescer progressivamente.</p>\n<ul>\n<li><strong>Formato:</strong> 11 × 18 cm;</li>\n<li><strong>Extensão:</strong> 64 a 160 páginas como faixa principal;</li>\n<li><strong>Capa:</strong> colorida, com acabamento simples e elegante;</li>\n<li><strong>Miolo:</strong> impressão em preto e branco;</li>\n<li><strong>Preço:</strong> popular e compatível com os custos reais de produção;</li>\n<li><strong>Identidade:</strong> coleção numerada, com projeto gráfico uniforme.</li>\n</ul>\n<p>O formato de 11 × 18 cm merece atenção por ter sido utilizado em “Pílulas de fé e sabedoria”, um dos casos de maior desempenho identificados na pesquisa.</p>\n<h2>6. Estratégia de distribuição</h2>\n<p>A Editora pode explorar canais complementares, sem depender de um único intermediário:</p>\n<ul>\n<li>venda direta na comunidade e nas dependências do Mosteiro;</li>\n<li>oferta em paróquias, igrejas, mosteiros e comunidades religiosas;</li>\n<li>parcerias com livrarias e lojas de artigos católicos;</li>\n<li>venda por meio de livrarias virtuais e distribuidores;</li>\n<li>divulgação e venda direta pelo site ou pelos canais digitais institucionais.</li>\n</ul>\n<p>A participação de igrejas e templos indicada no levantamento reforça a conveniência de desenvolver uma rede de distribuição ligada às comunidades católicas.</p>\n<h2>7. Próxima etapa: selecionar títulos concretos</h2>\n<p>O passo seguinte é transformar as tendências em uma lista de obras que possam efetivamente integrar o catálogo, dividida em três grupos:</p>\n<ol>\n<li><strong>Obras clássicas em domínio público:</strong> livros de santos, monges e autores espirituais, verificando também os direitos da tradução e da edição de referência.</li>\n<li><strong>Pequenas obras contemporâneas:</strong> livros de autores católicos cuja publicação dependa de autorização ou contrato.</li>\n<li><strong>Obras curtas pouco conhecidas:</strong> cartas, sermões, pequenos tratados e textos antigos que possam ser preparados como livros acessíveis.</li>\n</ol>\n<p>A prioridade recomendada é o primeiro grupo, que permite formar um catálogo próprio, de conteúdo perene e menor dependência de contratos com autores contemporâneos.</p>\n<hr>\n<h2>Conclusão</h2>\n<blockquote><p>Uma boa editora monástica não precisa competir com as grandes editoras em quantidade de lançamentos. Pode conquistar seu espaço oferecendo pequenas obras de grande valor espiritual, cuidadosamente selecionadas e muito bem editadas.</p></blockquote>\n<p><em>Este plano é um ponto de partida estratégico. Antes de definir tiragens, preços e metas de venda, será necessário levantar custos de impressão, acabamento, armazenamento, taxas dos canais de venda e capacidade de distribuição.</em></p>";

/**
 * Garante colunas próprias para o Plano de Vendas na mesma aba,
 * sem misturá-lo ao conteúdo editorial livre.
 */
function obterAbaPlanoVendas_() {
  const aba = obterAbaEditora_();
  const cabecalhos = [
    "Plano de Vendas HTML",
    "Plano atualizado em",
    "Plano atualizado por",
    "Versão do plano"
  ];
  const atuais = aba.getRange(1, 5, 1, 4).getValues()[0];
  if (atuais.some((v, i) => String(v || "") !== cabecalhos[i])) {
    aba.getRange(1, 5, 1, 4).setValues([cabecalhos]);
  }

  const linha = aba.getRange(2, 5, 1, 4).getValues()[0];
  if (!String(linha[0] || "").trim()) {
    aba.getRange(2, 5, 1, 4).setValues([[
      PLANO_VENDAS_INICIAL,
      new Date(),
      "Sistema",
      1
    ]]);
  }
  return aba;
}

/** Retorna o Plano de Vendas publicado. A leitura é compartilhada. */
function obterDadosPlanoVendas() {
  const aba = obterAbaPlanoVendas_();
  const linha = aba.getRange(2, 5, 1, 4).getValues()[0];
  const email = String(Session.getActiveUser().getEmail() || "")
    .trim()
    .toLowerCase();

  return {
    html: sanitizarHtmlEditora_(String(linha[0] || PLANO_VENDAS_INICIAL)),
    atualizadoEm: linha[1] instanceof Date
      ? Utilities.formatDate(linha[1], Session.getScriptTimeZone(), "dd/MM/yyyy 'às' HH:mm")
      : "",
    atualizadoPor: String(linha[2] || "Sistema"),
    versao: Number(linha[3] || 1),
    podeEditar: email === EDITORA_CONFIG.EMAIL_EDITOR
  };
}

/** Salva o Plano de Vendas com a mesma autorização administrativa da Editora. */
function salvarPlanoVendas(htmlInformado) {
  const email = exigirPermissaoEditora_();
  const html = sanitizarHtmlEditora_(String(htmlInformado || ""));

  if (!html.trim()) {
    throw new Error("O Plano de Vendas não pode ficar vazio.");
  }
  if (html.length > 50000) {
    throw new Error("O Plano de Vendas ultrapassa o limite de 50 mil caracteres.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const aba = obterAbaPlanoVendas_();
    const atual = Number(aba.getRange(2, 8).getValue() || 0);
    const versao = atual + 1;
    aba.getRange(2, 5, 1, 4).setValues([[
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


/* =========================================================
 * EDITORA — CATÁLOGO DE LIVROS
 * Dados em aba própria; leitura compartilhada e escrita restrita.
 * ========================================================= */

const CATALOGO_LIVROS_CONFIG = {
  ABA: "Catalogo_Livros",
  CABECALHOS: ["ID", "Título", "Autor", "Link do PDF principal", "Informações adicionais", "Atualizado em", "Atualizado por", "Ordem", "Link do PDF secundário"]
};

const RANKING_INICIAL_EDITORA = [
  ["Vida de São Bento", "São Gregório Magno"],
  ["O Segredo de Maria", "São Luís Maria Grignion de Montfort"],
  ["Via-Sacra", "Santo Afonso Maria de Ligório"],
  ["Setenário em Honra de São José", "Santo Afonso Maria de Ligório"],
  ["Novena ao Sagrado Coração de Jesus", "Santo Afonso Maria de Ligório"],
  ["Novena ao Menino Jesus de Praga", "Tradição carmelita"],
  ["Nove Dias Consagrados a Maria Auxiliadora", "São João Bosco"],
  ["Novena ao Divino Espírito Santo", "Santo Afonso Maria de Ligório"],
  ["O Divino Amor", "Santo Afonso Maria de Ligório"],
  ["Ditos de Luz e Amor", "São João da Cruz"],
  ["Tratado da Conformidade com a Vontade de Deus", "Santo Afonso Maria de Ligório"],
  ["Socorro aos Defuntos", "Santo Antônio Maria Claret"],
  ["Novena ao Espírito Santo", "Tradição devocional católica"],
  ["O Amor da Sabedoria Eterna", "São Luís Maria Grignion de Montfort"],
  ["Exclamações da Alma a Deus", "Santa Teresa de Jesus"],
  ["Tratado do Purgatório", "Santa Catarina de Gênova"],
  ["O Grande Meio da Oração", "Santo Afonso Maria de Ligório"],
  ["As Orações", "Santa Catarina de Sena"],
  ["Cautelas", "São João da Cruz"],
  ["Tratado da Oração e da Meditação", "São Pedro de Alcântara"],
  ["Tratado da Vida Espiritual", "São Vicente Ferrer"],
  ["Os Sete Dons do Espírito Santo", "São Boaventura"],
  ["De Diligendo Deo (O Amor de Deus)", "São Bernardo de Claraval"],
  ["Visitas ao Santíssimo Sacramento e a Maria Santíssima", "Santo Afonso Maria de Ligório"],
  ["Autobiografia", "Santa Margarida Maria Alacoque"],
  ["Os Verdadeiros Colóquios Espirituais", "São Francisco de Sales"],
  ["Não Morro... Entro na Vida — Últimos Colóquios", "Santa Teresinha do Menino Jesus"],
  ["Recreações Piedosas", "Santa Teresinha do Menino Jesus"],
  ["Sermões para o Advento e o Natal", "São Francisco de Sales"],
  ["Cartas Completas", "Santa Teresinha do Menino Jesus"]
];

function garantirRankingInicialCatalogo_(aba) {
  const ultima = aba.getLastRow();
  const dados = ultima >= 2 ? aba.getRange(2, 1, ultima - 1, 8).getValues() : [];
  const existentes = new Map();
  dados.forEach((linha, indice) => {
    const titulo = String(linha[1] || "").trim().toLocaleLowerCase("pt-BR");
    if (titulo) existentes.set(titulo, { linha: indice + 2, dados: linha });
  });

  RANKING_INICIAL_EDITORA.forEach((item, indice) => {
    const chave = item[0].toLocaleLowerCase("pt-BR");
    const encontrado = existentes.get(chave);
    const ordem = indice + 1;
    if (encontrado) {
      aba.getRange(encontrado.linha, 8).setValue(ordem);
    } else {
      aba.appendRow([Utilities.getUuid(), item[0], item[1], "", "", new Date(), "Sistema", ordem]);
    }
  });

  // O Tratado da Verdadeira Devoção já existente permanece no catálogo, agora em 31º.
  const dadosAtualizados = aba.getLastRow() >= 2
    ? aba.getRange(2, 1, aba.getLastRow() - 1, 8).getValues() : [];
  dadosAtualizados.forEach((linha, indice) => {
    const titulo = String(linha[1] || "").trim().toLocaleLowerCase("pt-BR");
    if (titulo === "tratado da verdadeira devoção à santíssima virgem") {
      aba.getRange(indice + 2, 8).setValue(31);
    }
  });

  // Registros que já existiam além do Tratado são preservados depois do ranking.
  let proximaOrdem = 32;
  dadosAtualizados.forEach((linha, indice) => {
    const titulo = String(linha[1] || "").trim().toLocaleLowerCase("pt-BR");
    if (!titulo) return;
    const pertenceAoRanking = RANKING_INICIAL_EDITORA.some(item => item[0].toLocaleLowerCase("pt-BR") === titulo);
    if (!pertenceAoRanking && titulo !== "tratado da verdadeira devoção à santíssima virgem" && !Number(linha[7])) {
      aba.getRange(indice + 2, 8).setValue(proximaOrdem++);
    }
  });
}

function obterAbaCatalogoLivros_() {
  const planilha = SpreadsheetApp.openById(SPREADSHEET_ID);
  let aba = planilha.getSheetByName(CATALOGO_LIVROS_CONFIG.ABA);
  if (!aba) {
    aba = planilha.insertSheet(CATALOGO_LIVROS_CONFIG.ABA);
    aba.getRange(1, 1, 1, CATALOGO_LIVROS_CONFIG.CABECALHOS.length)
      .setValues([CATALOGO_LIVROS_CONFIG.CABECALHOS]);
    aba.setFrozenRows(1);
  } else {
    const atual = aba.getRange(1, 1, 1, CATALOGO_LIVROS_CONFIG.CABECALHOS.length).getValues()[0];
    CATALOGO_LIVROS_CONFIG.CABECALHOS.forEach((cabecalho, indice) => {
      if (String(atual[indice] || "") !== cabecalho) {
        aba.getRange(1, indice + 1).setValue(cabecalho);
      }
    });
  }
  return aba;
}

function obterCatalogoLivros() {
  const aba = obterAbaCatalogoLivros_();
  garantirRankingInicialCatalogo_(aba);
  if (aba.getLastRow() < 2) {
    return { livros: [], podeEditar: String(Session.getActiveUser().getEmail() || "").trim().toLowerCase() === EDITORA_CONFIG.EMAIL_EDITOR };
  }

  const linhas = aba.getRange(2, 1, aba.getLastRow() - 1, 9).getValues();
  const livros = linhas.filter(l => String(l[0] || "").trim()).map(l => ({
    id: String(l[0]),
    titulo: String(l[1] || ""),
    autor: String(l[2] || ""),
    pdf: String(l[3] || ""),
    pdfSecundario: String(l[8] || ""),
    informacoes: String(l[4] || ""),
    atualizadoEm: l[5] instanceof Date
      ? Utilities.formatDate(l[5], Session.getScriptTimeZone(), "dd/MM/yyyy")
      : "",
    ordem: Number(l[7]) || 999999
  })).sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo, "pt-BR"));

  const email = String(Session.getActiveUser().getEmail() || "").trim().toLowerCase();
  return { livros: livros, podeEditar: email === EDITORA_CONFIG.EMAIL_EDITOR };
}

function salvarLivroCatalogo(livroInformado) {
  const email = exigirPermissaoEditora_();
  const livro = livroInformado || {};
  const titulo = String(livro.titulo || "").trim().slice(0, 250);
  const autor = String(livro.autor || "").trim().slice(0, 200);
  const pdf = String(livro.pdf || "").trim().slice(0, 2000);
  const pdfSecundario = String(livro.pdfSecundario || "").trim().slice(0, 2000);
  const informacoes = String(livro.informacoes || "").trim().slice(0, 5000);
  const idInformado = String(livro.id || "").trim();

  if (!titulo) throw new Error("Informe o título do livro.");
  if (!autor) throw new Error("Informe o autor.");
  if (pdf && !/^https?:\/\//i.test(pdf)) throw new Error("O PDF principal deve ter um link iniciado por http:// ou https://.");
  if (pdfSecundario && !/^https?:\/\//i.test(pdfSecundario)) throw new Error("O PDF secundário deve ter um link iniciado por http:// ou https://.");

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const aba = obterAbaCatalogoLivros_();
    const ultima = aba.getLastRow();
    const dados = ultima >= 2 ? aba.getRange(2, 1, ultima - 1, 9).getValues() : [];
    let linhaDestino = -1;

    if (idInformado) {
      linhaDestino = dados.findIndex(l => String(l[0]) === idInformado);
      if (linhaDestino < 0) throw new Error("Este livro não foi encontrado. Atualize o catálogo e tente novamente.");
      linhaDestino += 2;
    }

    const id = idInformado || Utilities.getUuid();
    const linhaAtual = linhaDestino > 0 ? dados[linhaDestino - 2] : null;
    const ordem = Number(livro.ordem) || (linhaAtual ? Number(linhaAtual[7]) || 999999 : Math.max(0, ...dados.map(l => Number(l[7]) || 0)) + 1);
    const valores = [[id, titulo, autor, pdf, informacoes, new Date(), email, ordem, pdfSecundario]];
    if (linhaDestino > 0) {
      aba.getRange(linhaDestino, 1, 1, 9).setValues(valores);
    } else {
      aba.getRange(aba.getLastRow() + 1, 1, 1, 9).setValues(valores);
    }
    SpreadsheetApp.flush();
    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

function excluirLivroCatalogo(idInformado) {
  exigirPermissaoEditora_();
  const id = String(idInformado || "").trim();
  if (!id) throw new Error("Identificador do livro inválido.");

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const aba = obterAbaCatalogoLivros_();
    if (aba.getLastRow() < 2) throw new Error("O catálogo está vazio.");
    const ids = aba.getRange(2, 1, aba.getLastRow() - 1, 1).getValues();
    const indice = ids.findIndex(l => String(l[0]) === id);
    if (indice < 0) throw new Error("Livro não encontrado.");
    aba.deleteRow(indice + 2);
    SpreadsheetApp.flush();
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}


/* =========================================================
 * KIDS ZONE — fichas e acompanhamento individual
 * Acesso integral exclusivo da conta da Hospedaria.
 * ========================================================= */
const KIDS_ZONE_CONFIG = {
  EMAIL_AUTORIZADO: "hospedaria@mosteirodasantacruz.org.br",
  ABA_CRIANCAS: "Kids_Criancas",
  ABA_REGISTROS: "Kids_Registros",
  NOMES_INICIAIS: [
    "Ir. Luís Otávio",
    "Ir. José Miguel Martins",
    "Ir. Tomás",
    "Ir. Rafael",
    "Ir. José Miguel Rocha",
    "Ir. Augusto",
    "Ir. José Antônio",
    "Ir. Gabriel",
    "Ir. Guilherme",
    "Ir. Bento",
    "Ir. Inaćio",
    "Ir. Pedro"
  ],
  TIPOS: ["progresso","desenvolvimento","acontecimento","preferencia","aprendizado","experiencia","figurinha","frequencia","leitura","livro_disponivel","atividade_geral","anotacao"],
  ABA_HORARIOS: "Kids_Horarios",
  ABA_CONFIG: "Kids_Config",
  AREAS_PADRAO: {
    progresso: "Progressos",
    desenvolvimento: "Desenvolvimento",
    acontecimento: "Acontecimentos",
    preferencia: "Preferências",
    aprendizado: "Aprendizados",
    experiencia: "Experiências",
    figurinha: "Figurinhas"
  }
};

const CENTRALCE_PERMISSOES = {
  ABA: "Centralce_Permissoes",
  ADMIN: "hospedaria@mosteirodasantacruz.org.br",
  MODULOS: ["kidszone", "editora"]
};

/* ORDEM GLOBAL DO MENU LATERAL */
const CENTRALCE_MENU = {
  CHAVE: "CENTRALCE_ORDEM_MENU_V1",
  MODULOS: ["bmm","lumen","editora","kidszone","nexus","vertex","feedback","correio","whatsapp","alces","administracao"]
};

function obterOrdemMenuCentralce_() {
  const props = PropertiesService.getScriptProperties();
  let salva = [];
  try { salva = JSON.parse(props.getProperty(CENTRALCE_MENU.CHAVE) || "[]"); } catch (e) {}
  const ordem = salva.filter((id,i) => CENTRALCE_MENU.MODULOS.includes(id) && salva.indexOf(id) === i);
  CENTRALCE_MENU.MODULOS.forEach(id => { if (!ordem.includes(id)) ordem.push(id); });
  return ordem;
}

function listarOrdemMenuCentralce() {
  exigirAdminCentralce_();
  return obterOrdemMenuCentralce_();
}

function salvarOrdemMenuCentralce(ordemInformada) {
  exigirAdminCentralce_();
  if (!Array.isArray(ordemInformada)) throw new Error("A ordem enviada é inválida.");
  const ordem = ordemInformada.map(id => String(id || "").trim().toLowerCase());
  const esperados = CENTRALCE_MENU.MODULOS.slice().sort();
  const recebidos = ordem.slice().sort();
  if (ordem.length !== esperados.length || recebidos.some((id,i) => id !== esperados[i])) throw new Error("A lista precisa conter cada módulo exatamente uma vez.");
  PropertiesService.getScriptProperties().setProperty(CENTRALCE_MENU.CHAVE, JSON.stringify(ordem));
  return {ok:true, ordem:ordem};
}
function emailCentralce_() {
  return String(Session.getActiveUser().getEmail() || "").trim().toLowerCase();
}

function exigirAdminCentralce_() {
  const email = emailCentralce_();
  if (!email || email !== CENTRALCE_PERMISSOES.ADMIN) {
    throw new Error("Acesso negado. Somente a Hospedaria pode administrar as permissões da Centralce.");
  }
  return email;
}

function obterAbaPermissoesCentralce_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let aba = ss.getSheetByName(CENTRALCE_PERMISSOES.ABA);
  if (!aba) {
    aba = ss.insertSheet(CENTRALCE_PERMISSOES.ABA);
    aba.getRange(1, 1, 1, 4).setValues([["Módulo", "E-mail", "Visualizar", "Editar"]]);
    aba.setFrozenRows(1);
  }
  if (aba.getLastRow() < 2) {
    aba.getRange(2, 1, 4, 4).setValues([
      ["kidszone", CENTRALCE_PERMISSOES.ADMIN, true, true],
      ["kidszone", "irgeraldomaria@gmail.com", true, false],
      ["editora", CENTRALCE_PERMISSOES.ADMIN, true, true],
      ["editora", "*", true, false]
    ]);
  }
  return aba;
}

function listarPermissoesCentralce() {
  exigirAdminCentralce_();
  const aba = obterAbaPermissoesCentralce_();
  const linhas = aba.getLastRow() > 1 ? aba.getRange(2, 1, aba.getLastRow() - 1, 4).getValues() : [];
  return linhas.filter(l => l[0] && l[1]).map(l => ({
    modulo: String(l[0]), email: String(l[1]),
    visualizar: l[2] === true, editar: l[3] === true,
    global: String(l[1]) === "*"
  }));
}

function salvarPermissaoCentralce(modulo, emailInformado, visualizar, editar) {
  exigirAdminCentralce_();
  const m = String(modulo || "").trim().toLowerCase();
  const email = String(emailInformado || "").trim().toLowerCase();
  if (!CENTRALCE_PERMISSOES.MODULOS.includes(m)) throw new Error("Módulo inválido.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Informe um endereço de e-mail válido.");
  if (email === "*" || (email === CENTRALCE_PERMISSOES.ADMIN && (visualizar !== true || editar !== true))) {
    throw new Error("As permissões administrativas da Hospedaria não podem ser removidas ou reduzidas.");
  }
  if (editar === true && visualizar !== true) throw new Error("A permissão de edição exige também permissão de visualização.");
  const aba = obterAbaPermissoesCentralce_();
  const dados = aba.getLastRow() > 1 ? aba.getRange(2, 1, aba.getLastRow() - 1, 4).getValues() : [];
  const indice = dados.findIndex(l => String(l[0]).toLowerCase() === m && String(l[1]).trim().toLowerCase() === email);
  const linha = [m, email, visualizar === true, editar === true];
  if (indice >= 0) aba.getRange(indice + 2, 1, 1, 4).setValues([linha]);
  else aba.appendRow(linha);
  SpreadsheetApp.flush();
  return {ok: true};
}

function revogarPermissaoCentralce(modulo, emailInformado) {
  exigirAdminCentralce_();
  const m = String(modulo || "").trim().toLowerCase();
  const email = String(emailInformado || "").trim().toLowerCase();
  if (!CENTRALCE_PERMISSOES.MODULOS.includes(m)) throw new Error("Módulo inválido.");
  if (email === "*" || email === CENTRALCE_PERMISSOES.ADMIN) throw new Error("Esta permissão protegida não pode ser revogada.");
  const aba = obterAbaPermissoesCentralce_();
  const dados = aba.getLastRow() > 1 ? aba.getRange(2, 1, aba.getLastRow() - 1, 4).getValues() : [];
  const indice = dados.findIndex(l => String(l[0]).toLowerCase() === m && String(l[1]).trim().toLowerCase() === email);
  if (indice < 0) throw new Error("Permissão não encontrada.");
  aba.deleteRow(indice + 2);
  return {ok: true};
}

function temPermissaoCentralce_(modulo, nivel, email) {
  const conta = String(email || emailCentralce_()).trim().toLowerCase();
  if (!conta) return false;
  if (conta === CENTRALCE_PERMISSOES.ADMIN) return true;
  const aba = obterAbaPermissoesCentralce_();
  const dados = aba.getLastRow() > 1 ? aba.getRange(2, 1, aba.getLastRow() - 1, 4).getValues() : [];
  const coluna = nivel === "editar" ? 3 : 2;
  return dados.some(l => String(l[0]).toLowerCase() === modulo &&
    (String(l[1]).trim().toLowerCase() === conta || String(l[1]).trim() === "*") &&
    l[coluna] === true);
}

function exigirPermissaoCentralce_(modulo, nivel) {
  const email = emailCentralce_();
  if (!email || !temPermissaoCentralce_(modulo, nivel, email)) {
    throw new Error(nivel === "editar"
      ? "Acesso negado. Sua conta possui somente permissão de visualização neste módulo."
      : "Acesso negado. Sua conta não está autorizada a visualizar este módulo.");
  }
  return email;
}

function exigirAcessoKidsZone_() {
  return exigirPermissaoCentralce_("kidszone", "visualizar");
}

function obterAbaKidsZone_(nome, cabecalhos) {
  const planilha = SpreadsheetApp.openById(SPREADSHEET_ID);
  let aba = planilha.getSheetByName(nome);
  if (!aba) {
    aba = planilha.insertSheet(nome);
    aba.getRange(1,1,1,cabecalhos.length).setValues([cabecalhos]);
    aba.setFrozenRows(1);
  } else {
    const atuais = aba.getRange(1,1,1,cabecalhos.length).getValues()[0];
    if (atuais.some((v,i)=>String(v||"")!==cabecalhos[i])) {
      throw new Error("A estrutura da aba "+nome+" foi alterada. Verifique os cabeçalhos antes de continuar.");
    }
  }
  return aba;
}

function inicializarKidsZone_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const criancas = obterAbaKidsZone_(KIDS_ZONE_CONFIG.ABA_CRIANCAS, ["ID","Ordem","Nome","Criada em","Criada por","Ativa"]);
    obterAbaKidsZone_(KIDS_ZONE_CONFIG.ABA_REGISTROS, ["ID","Criança ID","Tipo","Data","Título","Descrição","Quantidade","Criado em","Criado por"]);
    obterAbaKidsZone_(KIDS_ZONE_CONFIG.ABA_HORARIOS, ["Criança ID","Dia da semana","Atualizado em","Atualizado por"]);
    obterAbaKidsZone_("Kids_Cronograma", ["ID","Ordem","Horário","Evento","Descrição","Atualizado em","Atualizado por"]);
    if (criancas.getLastRow() < 2) {
      const linhas = KIDS_ZONE_CONFIG.NOMES_INICIAIS.map((nome,i)=>[Utilities.getUuid(),i+1,nome,new Date(),KIDS_ZONE_CONFIG.EMAIL_AUTORIZADO,true]);
      criancas.getRange(2,1,linhas.length,6).setValues(linhas);
    }
  } finally {
    lock.releaseLock();
  }
}

function obterAreasKidsZone_() {
  const aba = obterAbaKidsZone_(KIDS_ZONE_CONFIG.ABA_CONFIG, ["Identificador", "Nome"]);
  const ultima = aba.getLastRow();
  const atuais = ultima > 1 ? aba.getRange(2, 1, ultima - 1, 2).getValues() : [];
  const mapa = {};
  atuais.forEach(linha => {
    const chave = String(linha[0] || "");
    if (Object.prototype.hasOwnProperty.call(KIDS_ZONE_CONFIG.AREAS_PADRAO, chave)) {
      mapa[chave] = String(linha[1] || "").trim();
    }
  });
  const faltantes = Object.keys(KIDS_ZONE_CONFIG.AREAS_PADRAO)
    .filter(chave => !Object.prototype.hasOwnProperty.call(mapa, chave));
  if (faltantes.length) {
    const novas = faltantes.map(chave => [chave, KIDS_ZONE_CONFIG.AREAS_PADRAO[chave]]);
    aba.getRange(aba.getLastRow() + 1, 1, novas.length, 2).setValues(novas);
    novas.forEach(linha => mapa[linha[0]] = linha[1]);
  }
  Object.keys(KIDS_ZONE_CONFIG.AREAS_PADRAO).forEach(chave => {
    if (!mapa[chave]) mapa[chave] = KIDS_ZONE_CONFIG.AREAS_PADRAO[chave];
  });
  return mapa;
}

function kidsZoneSalvarAreas(informadas) {
  exigirPermissaoCentralce_("kidszone", "editar");
  const entrada = informadas || {};
  const chaves = Object.keys(KIDS_ZONE_CONFIG.AREAS_PADRAO);
  const areas = {};
  chaves.forEach(chave => {
    const nome = String(entrada[chave] || "").trim();
    if (!nome || nome.length > 45) {
      throw new Error("Cada área precisa ter um nome entre 1 e 45 caracteres.");
    }
    areas[chave] = nome;
  });
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const aba = obterAbaKidsZone_(KIDS_ZONE_CONFIG.ABA_CONFIG, ["Identificador", "Nome"]);
    const ultima = aba.getLastRow();
    const linhas = ultima > 1 ? aba.getRange(2, 1, ultima - 1, 2).getValues() : [];
    const indices = {};
    linhas.forEach((linha, i) => indices[String(linha[0] || "")] = i + 2);
    chaves.forEach(chave => {
      if (indices[chave]) aba.getRange(indices[chave], 2).setValue(areas[chave]);
      else aba.appendRow([chave, areas[chave]]);
    });
    SpreadsheetApp.flush();
    return {ok: true, areas: areas};
  } finally {
    lock.releaseLock();
  }
}

function kidsZoneObterDados() {
  exigirAcessoKidsZone_();
  inicializarKidsZone_();
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const aCriancas = ss.getSheetByName(KIDS_ZONE_CONFIG.ABA_CRIANCAS);
  const aRegistros = ss.getSheetByName(KIDS_ZONE_CONFIG.ABA_REGISTROS);
  const aHorarios = ss.getSheetByName(KIDS_ZONE_CONFIG.ABA_HORARIOS);
  const aCronograma = ss.getSheetByName("Kids_Cronograma");
  const rowsH = aHorarios && aHorarios.getLastRow()>1 ? aHorarios.getRange(2,1,aHorarios.getLastRow()-1,4).getValues() : [];
  const rowsS = aCronograma && aCronograma.getLastRow()>1 ? aCronograma.getRange(2,1,aCronograma.getLastRow()-1,7).getValues() : [];
  const rowsC = aCriancas.getLastRow()>1 ? aCriancas.getRange(2,1,aCriancas.getLastRow()-1,6).getValues() : [];
  const rowsR = aRegistros.getLastRow()>1 ? aRegistros.getRange(2,1,aRegistros.getLastRow()-1,9).getValues() : [];
  const criancas = rowsC.filter(r=>r[0] && r[5]!==false).map(r=>({id:String(r[0]),ordem:Number(r[1]),nome:String(r[2])})).sort((a,b)=>a.ordem-b.ordem);
  const registros = rowsR.filter(r=>r[0]).map(r=>({
    id:String(r[0]),criancaId:String(r[1]),tipo:String(r[2]),
    dataISO:r[3] instanceof Date ? Utilities.formatDate(r[3],Session.getScriptTimeZone(),"yyyy-MM-dd") : String(r[3]||""),
    data:r[3] instanceof Date ? Utilities.formatDate(r[3],Session.getScriptTimeZone(),"dd/MM/yyyy") : String(r[3]||""),
    titulo:String(r[4]||""),descricao:String(r[5]||""),quantidade:Number(r[6]||1),
    criadoEm:r[7] instanceof Date ? r[7].toISOString() : String(r[7]||""),
    autor:String(r[8]||"Hospedaria")
  }));
  const horarios = rowsH.filter(r=>r[0] && r[1]).map(r=>({criancaId:String(r[0]),dia:String(r[1])}));
  const cronograma = rowsS.filter(r=>r[0]).map(r=>({id:String(r[0]),ordem:Number(r[1]||1),horario:String(r[2]||""),titulo:String(r[3]||""),descricao:String(r[4]||"")})).sort((a,b)=>a.ordem-b.ordem||a.horario.localeCompare(b.horario));
  return {criancas:criancas,registros:registros,horarios:horarios,cronograma:cronograma,areas:obterAreasKidsZone_(),podeEditar:temPermissaoCentralce_("kidszone","editar")};
}

function kidsZoneSalvarRegistro(informado) {
  const email = exigirPermissaoCentralce_("kidszone", "editar");
  inicializarKidsZone_();
  const d = informado || {};
  const criancaId = String(d.criancaId||"").trim();
  const tipo = String(d.tipo||"").trim();
  const titulo = String(d.titulo||"").trim().slice(0,140);
  const descricao = String(d.descricao||"").trim().slice(0,4000);
  const dataTexto = String(d.data||"").trim();
  const quantidade = tipo==="figurinha" ? Number(d.quantidade||1) : 1;
  if ((!["livro_disponivel","atividade_geral"].includes(tipo) && !criancaId) || !KIDS_ZONE_CONFIG.TIPOS.includes(tipo) || !titulo) throw new Error("Dados obrigatórios inválidos.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataTexto)) throw new Error("Informe uma data válida.");
  if (tipo==="figurinha" && (!Number.isInteger(quantidade) || quantidade<1 || quantidade>500)) throw new Error("A quantidade de figurinhas deve ser de 1 a 500.");
  const partes=dataTexto.split("-").map(Number);
  const data=new Date(partes[0],partes[1]-1,partes[2],12,0,0);
  if (isNaN(data.getTime()) || data.getFullYear()!==partes[0] || data.getMonth()!==partes[1]-1 || data.getDate()!==partes[2]) throw new Error("Data inválida.");
  const ss=SpreadsheetApp.openById(SPREADSHEET_ID);
  const aC=ss.getSheetByName(KIDS_ZONE_CONFIG.ABA_CRIANCAS);
  const ids=aC.getLastRow()>1?aC.getRange(2,1,aC.getLastRow()-1,1).getValues().flat().map(String):[];
  if (criancaId && !ids.includes(criancaId)) throw new Error("Criança não encontrada.");
  if (["livro_disponivel","atividade_geral"].includes(tipo) && criancaId) throw new Error("Itens do quadro geral não podem ser vinculados a uma criança.");
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try {
    const aba=ss.getSheetByName(KIDS_ZONE_CONFIG.ABA_REGISTROS);
    const id=Utilities.getUuid();
    aba.appendRow([id,criancaId,tipo,data,titulo,descricao,quantidade,new Date(),email]);
    SpreadsheetApp.flush();
    return {ok:true,id:id};
  } finally { lock.releaseLock(); }
}



function kidsZoneAtualizarRegistro(idInformado, informado) {
  exigirPermissaoCentralce_("kidszone", "editar");
  inicializarKidsZone_();
  const id = String(idInformado || "").trim(), d = informado || {};
  const tipo = String(d.tipo || "").trim();
  const titulo = String(d.titulo || "").trim().slice(0,140);
  const descricao = String(d.descricao || "").trim().slice(0,4000);
  const dataTexto = String(d.data || "").trim();
  if (!id || !["leitura","experiencia","livro_disponivel","atividade_geral"].includes(tipo) || !titulo) throw new Error("Dados obrigatórios inválidos.");
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dataTexto)) throw new Error("Informe uma data válida.");
  const partes = dataTexto.split("-").map(Number);
  const data = new Date(partes[0],partes[1]-1,partes[2],12,0,0);
  if (isNaN(data.getTime()) || data.getFullYear()!==partes[0] || data.getMonth()!==partes[1]-1 || data.getDate()!==partes[2]) throw new Error("Data inválida.");
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const aba = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(KIDS_ZONE_CONFIG.ABA_REGISTROS);
    const last = aba.getLastRow();
    if (last < 2) throw new Error("Registro não encontrado.");
    const ids = aba.getRange(2,1,last-1,1).getValues().flat().map(String);
    const index = ids.indexOf(id);
    if (index < 0) throw new Error("Registro não encontrado.");
    const row = index + 2;
    const atual = aba.getRange(row,1,1,9).getValues()[0];
    if (!["leitura","experiencia","livro_disponivel","atividade_geral"].includes(String(atual[2])) || (["livro_disponivel","atividade_geral"].includes(String(atual[2])) && String(atual[1]||""))) throw new Error("Este registro não pode ser editado por esta lista.");
    if (["livro_disponivel","atividade_geral"].includes(tipo) !== (String(atual[1]||"")==="")) throw new Error("Não é possível alterar o vínculo deste registro.");
    aba.getRange(row,3,1,4).setValues([[tipo,data,titulo,descricao]]);
    SpreadsheetApp.flush();
    return {ok:true,id:id};
  } finally {
    lock.releaseLock();
  }
}

function kidsZoneSalvarHorario(criancaIdInformado, diaInformado, ativo) {
  exigirPermissaoCentralce_("kidszone", "editar");
  const criancaId = String(criancaIdInformado || "").trim();
  const dia = String(diaInformado || "").trim();
  const dias = ["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo"];
  if (!criancaId || !dias.includes(dia)) throw new Error("Criança ou dia da semana inválido.");
  inicializarKidsZone_();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const abaCriancas = ss.getSheetByName(KIDS_ZONE_CONFIG.ABA_CRIANCAS);
    const ids = abaCriancas.getLastRow()>1 ? abaCriancas.getRange(2,1,abaCriancas.getLastRow()-1,1).getValues().flat().map(String) : [];
    if (!ids.includes(criancaId)) throw new Error("Criança não encontrada.");
    const aba = ss.getSheetByName(KIDS_ZONE_CONFIG.ABA_HORARIOS);
    const linhas = aba.getLastRow()>1 ? aba.getRange(2,1,aba.getLastRow()-1,4).getValues() : [];
    const indice = linhas.findIndex(r=>String(r[0])===criancaId && String(r[1])===dia);
    if (ativo === true && indice < 0) aba.appendRow([criancaId,dia,new Date(),emailCentralce_()]);
    if (ativo !== true && indice >= 0) aba.deleteRow(indice+2);
    SpreadsheetApp.flush();
    return {ok:true};
  } finally {
    lock.releaseLock();
  }
}


function kidsZoneExcluirAnotacao(idInformado, criancaIdInformado) {
  exigirPermissaoCentralce_("kidszone", "editar");
  const id = String(idInformado || "").trim();
  const criancaId = String(criancaIdInformado || "").trim();
  if (!id || !criancaId) throw new Error("Anotação ou criança inválida.");
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const aba = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(KIDS_ZONE_CONFIG.ABA_REGISTROS);
    if (!aba || aba.getLastRow() < 2) throw new Error("Anotação não encontrada.");
    const linhas = aba.getRange(2,1,aba.getLastRow()-1,3).getValues();
    const indice = linhas.findIndex(r => String(r[0]) === id && String(r[1]) === criancaId && String(r[2]) === "anotacao");
    if (indice < 0) throw new Error("Anotação não encontrada ou não pertence a esta ficha.");
    aba.deleteRow(indice + 2);
    SpreadsheetApp.flush();
    return {ok:true};
  } finally { lock.releaseLock(); }
}

function kidsZoneSalvarEventoCronograma(informado) {
  exigirPermissaoCentralce_("kidszone", "editar");
  const d = informado || {};
  const idInformado = String(d.id || "").trim();
  const ordem = Number(d.ordem);
  const horario = String(d.horario || "").trim();
  const titulo = String(d.titulo || "").trim().slice(0,140);
  const descricao = String(d.descricao || "").trim().slice(0,1000);
  if (!Number.isInteger(ordem) || ordem < 1 || ordem > 99) throw new Error("A ordem deve ser um número inteiro entre 1 e 99.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horario)) throw new Error("Informe um horário válido.");
  if (!titulo) throw new Error("Informe o nome do evento.");
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const aba = obterAbaKidsZone_("Kids_Cronograma", ["ID","Ordem","Horário","Evento","Descrição","Atualizado em","Atualizado por"]);
    const ultima = aba.getLastRow();
    const linhas = ultima > 1 ? aba.getRange(2,1,ultima-1,7).getValues() : [];
    let linha = -1;
    if (idInformado) {
      const indice = linhas.findIndex(r => String(r[0]) === idInformado);
      if (indice < 0) throw new Error("Evento não encontrado. Atualize o cronograma.");
      linha = indice + 2;
    }
    const id = idInformado || Utilities.getUuid();
    const valores = [id,ordem,horario,titulo,descricao,new Date(),emailCentralce_()];
    if (linha > 0) aba.getRange(linha,1,1,7).setValues([valores]);
    else aba.appendRow(valores);
    SpreadsheetApp.flush();
    return {ok:true,id:id};
  } finally { lock.releaseLock(); }
}

function kidsZoneListarCronograma() {
  exigirAcessoKidsZone_();
  const aba = obterAbaKidsZone_("Kids_Cronograma", ["ID","Ordem","Horário","Evento","Descrição","Atualizado em","Atualizado por"]);
  const linhas = aba.getLastRow() > 1 ? aba.getRange(2,1,aba.getLastRow()-1,7).getValues() : [];
  const cronograma = linhas.filter(r=>r[0]).map(r=>({id:String(r[0]),ordem:Number(r[1]||1),horario:String(r[2]||""),titulo:String(r[3]||""),descricao:String(r[4]||"")})).sort((a,b)=>a.ordem-b.ordem||a.horario.localeCompare(b.horario));
  return {cronograma:cronograma};
}

function kidsZoneExcluirEventoCronograma(idInformado) {
  exigirPermissaoCentralce_("kidszone", "editar");
  const id = String(idInformado || "").trim();
  if (!id) throw new Error("Identificador do evento inválido.");
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const aba = obterAbaKidsZone_("Kids_Cronograma", ["ID","Ordem","Horário","Evento","Descrição","Atualizado em","Atualizado por"]);
    if (aba.getLastRow() < 2) throw new Error("Evento não encontrado.");
    const ids = aba.getRange(2,1,aba.getLastRow()-1,1).getValues().flat().map(String);
    const indice = ids.indexOf(id);
    if (indice < 0) throw new Error("Evento não encontrado.");
    aba.deleteRow(indice+2);
    SpreadsheetApp.flush();
    return {ok:true};
  } finally { lock.releaseLock(); }
}

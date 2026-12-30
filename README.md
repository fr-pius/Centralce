# Centralce — Mosteiro da Santa Cruz

A Centralce é a central administrativa do Mosteiro da Santa Cruz. Reúne serviços institucionais em um único espaço de trabalho, com menu lateral e visão geral, mantendo a independência dos sistemas externos.

Este README descreve o **estado do código na branch `main`**, para facilitar a retomada do projeto em qualquer conversa ou ambiente de desenvolvimento. Última revisão: 30/12/2026. Não substitui a leitura do código atual nem representa uma inspeção dos dados reais da planilha ou uma homologação do aplicativo publicado.

## 1. Arquitetura

- **Frontend:** HTML, CSS e JavaScript sem framework ou etapa de compilação. `Painel.html` é a interface principal, responsiva, com navegação entre áreas de trabalho.
- **Backend:** Google Apps Script (V8), no arquivo `Código.js`. `doGet(e)` é a entrada do aplicativo. O HTML é entregue pelo `HtmlService`; as telas próprias chamam funções do servidor por `google.script.run`, com callbacks de sucesso e erro.
- **Dados:** Google Sheets, por `SpreadsheetApp`. A planilha operacional é referenciada pela constante `SPREADSHEET_ID` no servidor. Alguns módulos inicializam abas e cabeçalhos quando necessário. Ordem global do menu em `PropertiesService.getScriptProperties()`.
- **Hospedagem:** Web App do Google Apps Script. O manifesto `appsscript.json` configura execução como o usuário que implantou (`USER_DEPLOYING`), acesso ao domínio (`DOMAIN`), fuso `America/Sao_Paulo` e registro de exceções no Stackdriver.
- **Versionamento e entrega:** este repositório GitHub é a referência do código; GitHub Actions e Google clasp sincronizam e atualizam a implantação existente.

Fluxo simplificado:

```text
Usuário institucional → Web App (doGet) → Painel.html
                                         ├─ Editora (HTML incluído no painel)
                                         ├─ Feedback / Kids Zone / Administração (iframes do próprio Apps Script)
                                         └─ Sistemas independentes (iframes externos)

Telas próprias → google.script.run → Código.js → Google Sheets / Script Properties

GitHub main → Actions → clasp push → clasp update-deployment → Web App existente
```

## 2. Módulos e situação atual

| Módulo | Implementação e finalidade |
|---|---|
| Visão geral | Página inicial e navegação da Centralce. |
| BMM | Biblioteca de Modelos do Mosteiro; aplicação independente em [fr-pius/BMM](https://github.com/fr-pius/BMM), incorporada por iframe do GitHub Pages. |
| Lumen | Portal da Paróquia, incorporado por iframe de outro Web App Apps Script. |
| Editora | Módulo próprio (catálogo, plano de vendas, painel de mercado e conteúdo editorial). |
| Kids Zone | Módulo próprio de acompanhamento individual e coletivo, sujeito a permissões. |
| Nexus | Sistema independente da Hospedaria, em [fr-pius/Nexus](https://github.com/fr-pius/Nexus), incorporado por iframe do Apps Script. |
| Vertex | Organizador de projetos independente, em [fr-pius/Vertex](https://github.com/fr-pius/Vertex), incorporado por iframe do GitHub Pages; menu e iframe condicionados à conta administrativa. |
| Feedback | Módulo próprio para consultar e acompanhar comentários originados nos serviços do Mosteiro. |
| ALCEs | Portal de assistentes, incorporado por iframe de [fr-pius/Alce](https://github.com/fr-pius/Alce). |
| Correio e WhatsApp | Espaços reservados para integrações futuras; não estão conectados. |
| Administração | Módulo próprio de gerenciamento de permissões e ordem global do menu; restrito à conta administrativa da Hospedaria. |

As URLs dos sistemas incorporados e os parâmetros de versão/cache ficam em `Painel.html`. A Centralce não contém a implementação desses sistemas nem substitui sua autenticação. No BMM, por exemplo, o parâmetro `v` na URL do iframe auxilia a atualização do conteúdo após alterações no projeto externo.

### Módulos próprios

**Feedback (`Feedback.html`)** — lista registros da aba `Feedback_Central` (data, ID, origem, página, comentário, situação e observações). Permite atualizar a situação (Recebido, Em análise, Atendido ou Arquivado) e observações por `obterFeedbacks()` e `atualizarFeedback()`. Não há verificação adicional de permissão por módulo nessas duas funções; aplica-se a restrição de acesso da implantação ao domínio.

**Editora (`Editora.html`)** — incluído no painel por `include('Editora')`. Possui quatro seções:
- Catálogo de livros: busca por título/autor, ordenação, cadastro, edição e exclusão, informações bibliográficas e até dois links de PDF por livro. O servidor mantém um ranking inicial de obras, reconciliado a cada consulta.
- Plano de Vendas: conteúdo comercial editável, separado do conteúdo editorial, com versão, data e autor da atualização.
- Painel de Mercado: dados, gráficos, rankings e fontes de pesquisa editorial inseridos no próprio HTML; não é uma consulta em tempo real.
- Conteúdo Editorial: página institucional editável com formatação textual. O servidor filtra tags e atributos HTML antes de gravar e retornar o conteúdo.

As funções principais são `obterDadosEditora`, `salvarConteudoEditora`, `obterDadosPlanoVendas`, `salvarPlanoVendas`, `obterCatalogoLivros`, `salvarLivroCatalogo` e `excluirLivroCatalogo`.

**Kids Zone (`KidsZone.html`)** — apresenta lista de fichas, pesquisa, registros individuais (progressos, desenvolvimento, acontecimentos, preferências, aprendizados, experiências, figurinhas, frequência, leituras e anotações), indicadores, acervo e atividades gerais. Inclui distribuição semanal de presença, cronograma de atividades com horários, edição de eventos e configuração dos nomes das áreas. A consulta central é `kidsZoneObterDados()`; as operações de gravação usam funções `kidsZoneSalvar*`, `kidsZoneAtualizarRegistro` e funções específicas de exclusão. O backend valida tipos, vínculos, datas e permissões; a interface utiliza `podeEditar` para oferecer controles de edição.

**Administração (`AdminPermissoes.html`)** — concede/revoga permissões de visualização e edição de Kids Zone e Editora por conta, e configura a ordem do menu para todos os usuários. Funções: `listarPermissoesCentralce`, `salvarPermissaoCentralce`, `revogarPermissaoCentralce`, `listarOrdemMenuCentralce` e `salvarOrdemMenuCentralce`.

## 3. Autenticação e permissões

A autenticação de usuários depende da sessão Google e da restrição de domínio do Web App; não existe um login próprio da Centralce nem um banco de senhas.

- `emailCentralce_()` identifica a conta pela sessão ativa (`Session.getActiveUser().getEmail()`).
- `temPermissaoCentralce_()` consulta as permissões por módulo, conta e nível; `exigirPermissaoCentralce_()` rejeita operações não autorizadas no servidor.
- A conta administrativa da Hospedaria, declarada em `CENTRALCE_PERMISSOES.ADMIN`, tem acesso integral aos módulos controlados e é a única autorizada a administrar permissões e a ordem global.
- A aba `Centralce_Permissoes` armazena módulo, e-mail, visualização e edição. A conta administrativa e a regra global (`*`) são protegidas pelas operações administrativas; edição pressupõe visualização.
- Kids Zone requer autorização explícita para visualizar; operações de escrita exigem edição. A Editora possui leitura compartilhada por padrão e escrita condicionada à autorização.
- A renderização condicional do menu controla a apresentação da interface, não substitui as verificações do servidor. Os sistemas externos incorporados devem aplicar sua própria autorização.

**Importante para manutenção:** atualmente o catálogo e o plano de vendas informam `podeEditar` pela comparação direta com `EDITORA_CONFIG.EMAIL_EDITOR`, enquanto suas gravações usam `exigirPermissaoEditora_()`, que consulta a tabela de permissões. A leitura desses dois endpoints também não executa a mesma verificação explícita de leitura usada por `obterDadosEditora()`. Trata-se de uma diferença no código atual, não de uma regra nova.

## 4. Persistência de dados

| Aba da planilha / armazenamento | Conteúdo |
|---|---|
| `Feedback_Central` | Comentários e acompanhamento da situação. |
| `Editora` | Conteúdo editorial (A:D) e plano de vendas (E:H), com metadados e versões independentes. |
| `Catalogo_Livros` | ID, título, autor, PDFs principal e secundário, informações, atualização, responsável e ordem. |
| `Centralce_Permissoes` | Permissões por módulo e conta. |
| `Kids_Criancas` | Cadastro de fichas, IDs, ordem e estado ativo. |
| `Kids_Registros` | Registros individuais e coletivos, vinculados por ID quando aplicável. |
| `Kids_Horarios` | Vínculos entre fichas e dias da semana. |
| `Kids_Cronograma` | Eventos, ordem, horário e descrição. |
| `Kids_Config` | Nomes das áreas configuráveis. |
| Script Properties: `CENTRALCE_ORDEM_MENU_V1` | Ordem global dos módulos do menu lateral. |

Diversas operações de escrita usam `LockService.getScriptLock()`, validações e `SpreadsheetApp.flush()`. Não alterar nomes de abas, cabeçalhos, IDs ou ordem das colunas sem avaliar a compatibilidade com os dados existentes. A planilha não é versionada neste repositório; não presumir que o código de inicialização corresponde ao conteúdo efetivamente armazenado.

## 5. Arquivos principais

| Arquivo | Responsabilidade |
|---|---|
| [Código.js](Código.js) | Backend: rotas, leitura/gravação, permissões e regras de cada módulo. |
| [Painel.html](Painel.html) | Layout principal, menu, navegação, iframes externos e inclusão da Editora. |
| [Editora.html](Editora.html) | Interface e lógica de apresentação da Editora. |
| [KidsZone.html](KidsZone.html) | Painel coletivo, fichas individuais e formulários. |
| [Feedback.html](Feedback.html) | Interface de consulta e gestão de feedbacks. |
| [AdminPermissoes.html](AdminPermissoes.html) | Administração de permissões e ordem global do menu. |
| [Cópia de Painel.html](C%C3%B3pia%20de%20Painel.html) | Cópia atualmente idêntica ao Feedback.html, sem referência em `doGet`; não é o painel principal ativo. |
| [appsscript.json](appsscript.json) | Manifesto da aplicação Apps Script. |
| [.github/workflows/sincronizar-apps-script.yml](.github/workflows/sincronizar-apps-script.yml) | Sincronização e publicação automáticas. |
| [.github/workflows/publicar-centralce.yml](.github/workflows/publicar-centralce.yml) | Publicação manual da implantação existente. |

Rotas de `doGet(e)`: sem parâmetro de módulo, renderiza `Painel`; `module=feedback`, `module=kidszone` e `module=administracao` retornam suas respectivas páginas, com as verificações aplicáveis. A Editora não tem rota separada.

## 6. Sincronização e publicação

O projeto não é publicado pelo GitHub Pages: o aplicativo principal utiliza Apps Script.

### Automática — fluxo habitual

1. Um push em `main` aciona **Sincronizar e publicar Centralce**.
2. O job `sync` baixa o repositório, prepara Node.js 22, instala `@google/clasp` e restaura a configuração.
3. O comando `clasp push --force` envia o código ao projeto Apps Script.
4. Após sucesso de `sync`, o job `publish` atualiza a implantação existente usando `clasp update-deployment`, conservando o identificador e a URL da aplicação.
5. O workflow verifica tanto a saída do comando quanto o texto de resposta em busca de erros da API. Conferir os dois jobs em [GitHub Actions](https://github.com/fr-pius/Centralce/actions).

A credencial de automação do Google fica no segredo do GitHub Actions `CLASPRC_JSON_B64`; é decodificada para `$HOME/.clasprc.json` durante a execução. A configuração `.clasp.json` é criada no runner com o ID do projeto. Não versionar credenciais, tokens ou valores do segredo; os arquivos de configuração locais estão no `.gitignore`. As credenciais da automação são distintas da sessão Google dos usuários.

### Manual — alternativa existente

O workflow **Publicar Centralce** possui `workflow_dispatch`, recebe uma descrição de versão, exige a branch `main` e aguarda o sucesso do workflow automático no mesmo commit antes de atualizar a mesma implantação. Como o fluxo automático já publica, normalmente não é necessário executá-lo em seguida.

### Diagnóstico rápido

- Se `sync` falhar, examine primeiro autenticação, configuração e saída de `clasp push`.
- Se `publish` falhar, leia a saída de `clasp update-deployment` e a verificação posterior; não conclua que a implantação falhou sem conferir o log.
- Em 30/12/2026, o commit [6996cec](https://github.com/fr-pius/Centralce/commit/6996cec24d5230603fe51079afb048ffc71ef140) corrigiu uma aspa incorreta no `grep` do workflow automático. O log anterior já indicava atualização para a versão 94, mas o Bash encerrava com código 2. Não foi necessário alterar credenciais ou criar implantação.
- Os workflows usam grupos de concorrência; novos pushes podem substituir execuções pendentes. Verifique o resultado do commit mais recente, não apenas o de um intermediário.

## 7. Como retomar o projeto em outro Chat

1. Ler este README e conferir a versão atual da branch `main`, o histórico recente e o estado do GitHub Actions.
2. Identificar se o pedido diz respeito à Centralce ou a um sistema externo incorporado. Alterações internas do BMM, Nexus, Vertex, Lumen e ALCEs devem ser examinadas no respectivo projeto.
3. Para mudanças em menus, iframes e cache, começar por `Painel.html`; para regras, permissões e persistência, começar por `Código.js`; para telas próprias, examinar o HTML do módulo.
4. Preservar os módulos que não fazem parte da alteração, os dados, a implantação existente e as restrições de acesso. Testar tanto contas de edição quanto de leitura quando aplicável.
5. Antes de concluir uma alteração, verificar o diff, a compatibilidade com o Apps Script e os logs de sincronização/publicação. Um commit em `main`, inclusive de documentação, aciona o workflow automático.
6. Atualizar este README sempre que houver mudanças relevantes na arquitetura, nos módulos, nas permissões, no armazenamento ou na publicação. Distinguir funcionamento comprovado de intenção, planos e questões ainda não verificadas.

## 8. Pontos a conferir em futuras manutenções

- Uniformizar a aplicação e os indicadores de permissão da Editora (ver seção 3), se a delegação de edição for necessária.
- Em `Painel.html`, a função `ocultarViews()` acessa `vertexView` diretamente, mas essa seção é renderizada somente para a conta administrativa. Conferir a navegação com contas não administrativas e a existência do elemento antes de manipulá-lo.
- O ranking inicial do catálogo é reconciliado a cada consulta; avaliar esse comportamento antes de alterar a ordenação ou excluir títulos iniciais.
- A interface contém espaços reservados e alguns rótulos/comentários antigos. Usar os caminhos efetivos de execução como referência; Correio e WhatsApp não são integrações prontas.

Esses pontos foram identificados pela leitura do código e não foram modificados nem testados em produção como parte desta documentação.

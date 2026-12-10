# Cockpit Agrícola — Diretrizes do Projeto

## Identidade e Nomenclatura do Domínio

- **Nome oficial do sistema:** `Cockpit Agrícola` — **Grupo Farroupilha** (`https://www.grupofarroupilha.com/`).
- **Idioma:** toda a interface, mensagens, toasts, labels e notas de versão devem estar em Português do Brasil (`pt-BR`), com linguagem clara de negócio.
- **Padronização de termos:** utilizar sempre **Fazenda** (evitando "Filial", "Unidade" ou "Empresa" na UI) para referenciar as fazendas/filiais cadastradas.
- **Menus institucionais:** configurações administrativas ficam em **Administração** (`/configuracoes`) e as informações da plataforma/changelog ficam em **Sobre & Novidades** (`/sistema`).

## Versionamento e Atualização Automática de "Sobre & Novidades"

- **Regra obrigatória para qualquer evolução:** sempre que concluir uma nova funcionalidade, melhoria relevante, ajuste de segurança/permissão ou correção de bug perceptível ao usuário final, atualize o catálogo de versões em `src/config/releases.ts` (`APP_RELEASES`).
- **Versionamento Semântico (`MAJOR.MINOR.PATCH`):**
  - Incrementar `MINOR` (ex.: `1.5.0` → `1.6.0`) para novas funcionalidades ou melhorias relevantes.
  - Incrementar `PATCH` (ex.: `1.5.0` → `1.5.1`) para correções de bugs ou pequenos ajustes operacionais/visuais.
  - Se o primeiro item de `APP_RELEASES` já for da mesma data (liberação do dia ainda em andamento), pode agrupar a entrega na mesma versão ou abrir uma nova versão caso a anterior já tenha sido publicada em produção.
- **Formato das entradas:**
  - Escreva `titulo` e `descricao` em linguagem voltada ao usuário final (não mencione nomes de arquivos, endpoints internos ou detalhes técnicos).
  - Classifique cada item com `categoria`: `"novidade" | "melhoria" | "seguranca" | "correcao"` e preencha `modulo` (ex.: `"Cockpit"`, `"Planejamento"`, `"Integrações API"`, `"Auditoria"`, `"Administração"`).
  - `APP_INFO.versaoAtual` é calculado automaticamente a partir do primeiro item de `APP_RELEASES`, atualizando a sidebar e a tela **Sobre & Novidades** sem passos extras.

## Arquitetura do Projeto

- **Desacoplamento Frontend / Backend:** o frontend web (`src/`, React + TypeScript + TanStack Router) é exclusivamente de apresentação e consome o backend Django REST (`backend/`, sob `/api/v1/`). Não acoplar o frontend diretamente ao banco de dados.
- **Login isolado:** manter a rota `/login` renderizada fora do `AppShell`.
- **Persistência sem migrações quando aplicável:** para configurações administrativas e parâmetros dinâmicos (como regras de auditoria, permissões granulares do Planejamento, configuração de Merge, Regras Automáticas e Parâmetros Query das APIs), priorizar armazenamento em JSON na tabela `ParametroSistema` para evitar migrações desnecessárias no SQL Server de produção.

## Regras de Negócio Críticas (Não Regredir)

- **Controle de Acesso (RBAC):**
  - Permissões de tela e ação devem respeitar integralmente `GrupoPermissao` + `PermissaoModulo` e o isolamento por fazenda do perfil do usuário (nunca fixar permissões em código).
  - Na tela de **Planejamento**, as permissões granulares por status e campo (`backend/apps/operations/planning_permissions.py`) são sempre uma **interseção/refinamento** sobre o grupo padrão (ex.: só é possível liberar exclusão granular se o grupo padrão permitir excluir). Administradores mantêm acesso irrestrito.
- **Auditoria e Justificativa Obrigatória:**
  - Campos configurados no Log de Alterações para exigir justificativa disparam HTTP `428 Precondition Required` com rollback transacional, tratados globalmente em `src/services/api.ts` via `AuditJustificationModal` (solicitando apenas 1 justificativa por ação ou lote).
  - Respeitar a opção de exigir justificativa somente quando já havia conteúdo anterior no campo.
  - Nas integrações API, a justificativa obrigatória aplica-se **exclusivamente** ao fluxo de **Merge / Atualização confirmada**; inclusões diretas gravam apenas a observação padrão de integração.
- **Integrações API (`backend/apps/core/integracoes.py` e `integracoes_merge.py`):**
  - Respeitar os dois modos configuráveis por API: `INCLUIR_DIRETO` (inclui sem buscar candidatos se não achar `id_externo`; se achar, atualiza somente `campos_alteracao_permitidos`) e `FLUXO_CONFIRMACAO` (todos os registros passam pela tela de confirmação usando `campos_correspondencia` e `campos_alteracao_permitidos`).
  - Aplicar `regras_automaticas` (`SE ... ENTÃO ...`) em ordem de prioridade de cima para baixo (para o mesmo campo destino, a primeira regra satisfeita vence).
  - Suportar `parametros_query` (`FIXO` ou `SOLICITAR` na sincronização) nas requisições GET e no Teste de Conexão.
- **Cockpit (Cronograma Gantt):**
  - Na ordenação por datas (`ASC`/`DESC`), usar sempre a **menor** data de plantio e a **maior** data de colheita dentro do período visível selecionado.
  - Manter a opção de agrupar ou desagrupar por Fazenda (padrão agrupado).
- **Status do Planejamento:** utilizar apenas os status operacionais ativos (`RASCUNHO`, `PLANEJADO`, `FINALIZADO` [exibido como "Plantado"], `COLHIDO`, `CANCELADO`), sem exibir status legados nos filtros.

## Validação e Boas Práticas

- Ao alterar arquivos Python em `backend/`, validar compilação (`python -m py_compile`) e testar a lógica alterada antes de concluir.
- Ao alterar arquivos React/TypeScript em `src/`, verificar integridade sintática, tipagem e compatibilidade de props dos componentes reutilizados.
- Ao introduzir novas regras de negócio no backend, garantir que sejam aplicadas no servidor (nunca confiar apenas em bloqueios visuais no frontend).

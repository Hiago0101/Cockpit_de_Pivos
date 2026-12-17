export type ReleaseChangeCategory = "novidade" | "melhoria" | "seguranca" | "correcao";

export interface ReleaseChangeItem {
  categoria: ReleaseChangeCategory;
  titulo: string;
  descricao: string;
  modulo?: string;
}

export interface ReleaseEntry {
  versao: string;
  data: string;
  titulo: string;
  resumo: string;
  alteracoes: ReleaseChangeItem[];
}

export const APP_RELEASES: ReleaseEntry[] = [
  {
    versao: "1.12.0",
    data: "17/12/2026",
    titulo: "Troca Segura de ID Externo em Todas as Integrações API",
    resumo:
      "Todas as integrações API passaram a suportar o campo opcional 'ID Externo Anterior', permitindo migrar chaves externas de registros já cadastrados com casamento exato, sem duplicidade e preservando todo o histórico.",
    alteracoes: [
      {
        categoria: "novidade",
        modulo: "Integrações API",
        titulo: "Campo opcional 'ID Externo Anterior' disponível em todas as integrações",
        descricao:
          "Disponibilizado na Amarração de Campos de todas as integrações (Planejamento, Fazendas, Talhões, Safras, Culturas, Variedades, Parceiros, Grupos de Produto, Produtos e Operações) o campo opcional 'ID Externo Anterior'. Quando preenchido durante uma troca de chave, o sistema localiza exatamente o registro atual pelo ID antigo e atualiza para o novo ID Externo no mesmo cadastro, preservando histórico, auditoria, KML e vínculos, com bloqueio automático contra colisões.",
      },
      {
        categoria: "melhoria",
        modulo: "Integrações API",
        titulo: "Visualização dedicada de troca de ID Externo na tela de confirmação",
        descricao:
          "Na tela de conciliação/sincronização, registros localizados pelo ID Externo Anterior passam a ser destacados com o comparativo 'ID Antigo → ID Novo', pré-selecionados para atualização segura e filtráveis pelo indicador de alterações do topo, com suporte à confirmação individual ou em lote.",
      },
    ],
  },
  {
    versao: "1.11.1",
    data: "16/12/2026",
    titulo: "Flexibilização de Datas de Planejamento entre Safras",
    resumo:
      "Permitido cadastrar e editar planejamentos com data de plantio anterior ao início ou colheita posterior ao fim da safra selecionada.",
    alteracoes: [
      {
        categoria: "melhoria",
        modulo: "Planejamento",
        titulo: "Liberação de planejamentos que cruzam o período da safra",
        descricao:
          "Removido o bloqueio que exigia que as datas de plantio e colheita estivessem estritamente contidas no intervalo da safra selecionada, permitindo registrar cultivos que iniciam antes ou encerram após a virada da safra (mantendo a validação cronológica de que a colheita não pode ser anterior ao plantio).",
      },
    ],
  },
  {
    versao: "1.11.0",
    data: "15/12/2026",
    titulo: "Tabela DE/PARA de Valores nas Integrações API",
    resumo:
      "Agora cada campo mapeado nas Integrações API permite configurar regras DE/PARA para traduzir siglas e códigos da API externa para os valores padronizados do Cockpit Agrícola.",
    alteracoes: [
      {
        categoria: "melhoria",
        modulo: "Cockpit",
        titulo: "Indicador visual de carregamento ao alterar filtros e recarregar dados",
        descricao:
          "Adicionada barra de progresso animada e selo flutuante de atualização ('Atualizando dados...' / 'Recalculando...') mantendo o conteúdo anterior visível e esmaecido enquanto os filtros recarregam nas telas de Indicadores, Eficiência dos Talhões/Pivôs, Cronograma do Cockpit, Planejamento e Alertas, evitando dúvidas sobre dados ainda em atualização.",
      },
      {
        categoria: "melhoria",
        modulo: "Indicadores",
        titulo: "Seleção de safras exibidas nas tabelas e curva de Evolução entre Safras",
        descricao:
          "Adicionada barra para marcar ou desmarcar individualmente as safras exibidas na aba 'Evolução entre Safras', iniciando por padrão com as 5 safras mais recentes marcadas (com atalhos 'Últimas 5' e 'Exibir todas'), recalculando automaticamente a Média e a variação da última safra conforme as safras selecionadas, além de legendas mais claras de ocupação temporal e quantidade de pivôs/talhões em cada célula.",
      },
      {
        categoria: "melhoria",
        modulo: "Cockpit",
        titulo: "Modo 'Marcação / Divisões' (cor uniforme) no Mapa Territorial dos Talhões",
        descricao:
          "Adicionada no cabeçalho do Mapa Territorial dos Talhões a opção de alternar entre a visualização colorida por Cultura/Parceiro e o modo 'Marcação / Divisões', que exibe todos os talhões e suas subdivisões vigentes com a mesma cor uniforme, contornos destacados e etiquetas de identificação.",
      },
      {
        categoria: "correcao",
        modulo: "Cadastros",
        titulo: "Correção dos títulos e ordenação das colunas em Operações, Produtos e Grupos de Produto",
        descricao:
          "Corrigida a exibição dos títulos das colunas e o clique de ordenação nas tabelas dos cadastros de Operações, Produtos e Grupos de Produto.",
      },
      {
        categoria: "melhoria",
        modulo: "Indicadores",
        titulo: "Eficiência dos Talhões consolidada por Ciclo do Talhão Lógico + Nível Visual de Culturas/Variedades",
        descricao:
          "O cálculo do indicador 'Ciclo dos Talhões' passou a consolidar os planejamentos por ciclo produtivo de cada talhão lógico (ex.: Verão, Inverno), utilizando a menor data de plantio e a maior data de colheita do ciclo para evitar dupla contagem quando há múltiplas culturas ou variedades no mesmo ciclo. Além disso, foram adicionados botões expansíveis na tabela e na Memória de Cálculo Auditável para abrir mais um nível e visualizar todas as culturas e variedades plantadas com suas datas, status, parceiro e área.",
      },
      {
        categoria: "novidade",
        modulo: "Integrações API",
        titulo: "Configuração de Tabela DE/PARA por campo na Amarração de Campos",
        descricao:
          "Adicionada a opção 'De/Para' diretamente em cada campo mapeado nas Integrações API (ex.: traduzir TP_OPERACAO 'M' → Mecanizado, 'S' → Semi-mecanizada e 'E' → Manual, ou qualquer outro campo/sigla de qualquer API). Suporta múltiplos sinônimos separados por vírgula, seletor guiado para campos de lista fechada, visualização imediata no Teste de Conexão e aplicação automática tanto na Inclusão Direta quanto no Fluxo de Confirmação (Merge).",
      },
    ],
  },
  {
    versao: "1.10.0",
    data: "14/12/2026",
    titulo: "Menu Multinível e Novos Cadastros: Grupos de Produto, Produtos e Operações",
    resumo:
      "Nova organização do menu lateral em 2 níveis separando Operação e Cadastros (com busca rápida e breadcrumb dinâmico), além dos novos cadastros de Grupos de Produto, Produtos e Operações Agrícolas integrados a permissões, auditoria e API.",
    alteracoes: [
      {
        categoria: "novidade",
        modulo: "Cadastros",
        titulo: "Importação de KML em Lote por Fazenda (Confirmação estilo Merge)",
        descricao:
          "Disponibilizada nos cadastros de Talhão Físico e Talhão (Lógico) a opção 'KML em Lote', permitindo selecionar a fazenda e enviar múltiplos arquivos .kml (ou um único KML com vários polígonos). O sistema identifica automaticamente os talhões pelo código, exibe prévia visual comparando o shape atual e o novo, permite optar individualmente ou em massa pela atualização do Shape/KML e/ou da Área do Talhão (ha), escolher entre atualizar a vigência atual ou criar nova vigência, e confirmar individualmente ou em lote.",
      },
      {
        categoria: "melhoria",
        modulo: "Cadastros",
        titulo: "Campo Ciclo opcional no cadastro de Talhões",
        descricao:
          "O vínculo de Ciclo no cadastro de Talhões (lógicos) passou a ser opcional, permitindo criar, editar ou limpar o ciclo vinculado sem obrigatoriedade (o cadastro de Talhão Físico já não exige ciclo).",
      },
      {
        categoria: "melhoria",
        modulo: "Cadastros",
        titulo: "Coluna de Área Total dos Talhões Lógicos no Cadastro de Talhão Físico",
        descricao:
          "Adicionada na tabela e nos detalhes de Talhões Físicos a coluna ordenável 'Área Lógicos (ha)', somando automaticamente os hectares dos talhões lógicos vinculados e vigentes conforme a visão selecionada (Vigentes, Futuros, Encerrados ou consulta em data específica), com indicador de diferença frente à área física e detalhamento individual no tooltip.",
      },
      {
        categoria: "novidade",
        modulo: "Indicadores",
        titulo: "Eficiência dos Talhões: Ciclo dos Talhões, Taxa de Otimização & Ociosidade, Evolução entre Safras e Memória de Cálculo",
        descricao:
          "Criada a nova aba 'Eficiência dos Talhões' nos Indicadores com o indicador 'Ciclo dos Talhões' nos 4 níveis (Empresa → Fazenda → Talhão Físico → Talhão Lógico), filtro de status (Rascunho e Planejado desmarcados por padrão), critérios 'Proporcional (Ocupação na Safra)' e 'Por Colheita (Colheitas na Safra)' calculados diretamente pelos dias na safra, cards de Ocupação Temporal e Taxa de Otimização (Ociosidade), visão dedicada de Ranking e Janelas Ociosas com datas exatas, filtros com busca, Evolução entre Safras e Memória de Cálculo Auditável com exportação CSV.",
      },
      {
        categoria: "melhoria",
        modulo: "Cockpit",
        titulo: "Novo alerta de Área Planejada maior que a área cadastrada no Talhão",
        descricao:
          "Adicionado na aba Alertas o indicador e filtro 'Área maior que o talhão', destacando planejamentos cuja área apontada ultrapassa a área vigente cadastrada do talhão (exibindo a comparação e o excedente em hectares), com ajuste direto da área pelo modal de edição.",
      },
      {
        categoria: "melhoria",
        modulo: "Planejamento",
        titulo: "Vínculo obrigatório de Talhão (cadastro de Talhão) no Planejamento",
        descricao:
          "Ao criar ou editar planejamentos agrícolas, a seleção do Talhão vinculado passa a listar exclusivamente os talhões cadastrados (sem opção de vincular apenas o talhão físico inteiro), com validação garantida também no servidor.",
      },
      {
        categoria: "melhoria",
        modulo: "Plataforma",
        titulo: "Menu lateral otimizado em 2 níveis (Operação × Cadastros) com busca rápida",
        descricao:
          "O menu lateral foi reorganizado separando telas de rotina diária (Operação: Cockpit e Planejamento) dos cadastros mestres em submenus expansíveis por domínio (Estrutura & Áreas, Agrícola & Safra, Insumos & Operações e Parceiros), com filtro rápido de telas (Ctrl+K), menu flutuante quando recolhido e breadcrumb dinâmico no topo.",
      },
      {
        categoria: "novidade",
        modulo: "Cadastros",
        titulo: "Cadastro de Grupos de Produto, Produtos e Operações",
        descricao:
          "Disponibilizadas três novas telas na seção 'Insumos & Operações': Grupos de Produto (código, descrição e ID externo), Produtos (código, descrição, vínculo obrigatório com Grupo de Produto e ID externo) e Operações (código, descrição, classificação Manual / Mecanizado / Semi-mecanizada e ID externo).",
      },
      {
        categoria: "novidade",
        modulo: "Integrações API",
        titulo: "Sincronização via API, Merge e Controle de Permissões para os novos cadastros",
        descricao:
          "Os cadastros de Grupos de Produto, Produtos e Operações passam a contar com configuração em Integrações API (incluindo fluxo de confirmação/Merge e regras automáticas), controle granular na matriz de Grupos de Permissão (incluindo 'Pode Sincronizar') e rastreabilidade completa no Log de Alterações.",
      },
    ],
  },
  {
    versao: "1.9.0",
    data: "12/12/2026",
    titulo: "Indicador de Eficiência de Planejamento (Previsto × Realizado)",
    resumo:
      "Nova análise gerencial na tela de Indicadores medindo a aderência entre datas planejadas e realizadas de plantio, colheita e duração do ciclo, com margem de tolerância interativa em dias, comparativos por Fazenda e Cultura e detalhamento dos maiores desvios.",
    alteracoes: [
      {
        categoria: "novidade",
        modulo: "Indicadores",
        titulo: "Índice de Eficiência de Planejamento (Aderência Previsto × Realizado)",
        descricao:
          "Adicionado novo indicador no topo da tela e aba dedicada 'Eficiência de Planejamento' comparando datas previstas e realizadas de plantio, colheita e duração do ciclo, com margem de tolerância configurável na hora (0d a ±90d, padrão ±7d) e alternância entre visão por quantidade de planos ou ponderada por área (ha).",
      },
      {
        categoria: "novidade",
        modulo: "Indicadores",
        titulo: "Faixas de desvio, ranking por Fazenda/Cultura e detalhamento dos maiores desvios",
        descricao:
          "Inclui distribuição visual em 5 faixas (muito adiantado até atraso crítico), desvio médio absoluto, tendência (viés), mediana, comparativo de eficiência por Fazenda e por Cultura e tabela pesquisável com os planejamentos que mais desviaram do cronograma.",
      },
    ],
  },
  {
    versao: "1.8.0",
    data: "12/12/2026",
    titulo: "Guia Interativo de Fluxo Operacional e Ajuda Rápida por Tela",
    resumo:
      "Nova página interativa 'Como Funciona' para onboarding de novos usuários apresentando todo o fluxo operacional do sistema, responsáveis configuráveis por etapa, ciclo de status, matriz de grupos e ajuda contextual no topo de todas as telas.",
    alteracoes: [
      {
        categoria: "melhoria",
        modulo: "Plataforma",
        titulo: "Layout fluido em tela cheia adaptável para monitores grandes e ultrawide",
        descricao:
          "Removida a limitação fixa de largura máxima das telas do sistema (Cockpit, Planejamento, Cadastros, Indicadores, Administração, Sobre & Novidades e Como Funciona), aproveitando integralmente a largura de monitores maiores e ultrawide mantendo margens laterais confortáveis.",
      },
      {
        categoria: "novidade",
        modulo: "Plataforma",
        titulo: "Página interativa 'Como Funciona' com fluxo operacional passo a passo",
        descricao:
          "Criada a tela de Fluxo Operacional em 6 etapas (Realiza Planejamento, Efetiva Planejamento, Monitora Operação & Alertas, Atualizações via ERP, Indicadores e Consultas/Histórico), destacando automaticamente o papel do usuário logado em cada etapa, base cadastral de apoio, ciclo de status, visão 'Quem Faz o Quê' e perguntas frequentes.",
      },
      {
        categoria: "novidade",
        modulo: "Administração",
        titulo: "Personalização de equipes, pessoas responsáveis e links de treinamento por etapa",
        descricao:
          "Administradores podem editar diretamente na tela 'Como Funciona' a equipe responsável, pessoas de referência, contatos, grupos de permissão vinculados, observações internas e links de vídeo/manual de cada etapa (com opção de restaurar o padrão).",
      },
      {
        categoria: "melhoria",
        modulo: "Plataforma",
        titulo: "Botão '?' de Ajuda Rápida no topo, atalho em Sobre & Novidades e boas-vindas no 1º acesso",
        descricao:
          "Adicionado o botão '?' no cabeçalho de todas as telas com resumo contextual e atalho direto para o Fluxo Operacional, destaque dedicado dentro de Sobre & Novidades e faixa de boas-vindas no primeiro acesso do colaborador.",
      },
    ],
  },
  {
    versao: "1.7.0",
    data: "11/12/2026",
    titulo: "Classificação de Condição e Tipo de Irrigação nos Talhões",
    resumo:
      "Os cadastros de Talhão Físico e Talhão (Subdivisão) agora permitem classificar áreas de Sequeiro ou Irrigado e identificar o Tipo de Irrigação (Pivô ou Gotejamento), com filtros dedicados e suporte nas integrações via API.",
    alteracoes: [
      {
        categoria: "novidade",
        modulo: "Indicadores & Alertas",
        titulo: "Indicadores de área Irrigada × Sequeiro, safra vigente selecionada por padrão e filtro de irrigação em Indicadores, Alertas e Mapa",
        descricao:
          "A aba Indicadores agora inicia automaticamente filtrada pela safra vigente (assim como Alertas), traz o painel consolidado de Área Planejada por Condição e Tipo de Irrigação (Irrigado Total, Pivô, Gotejamento e Sequeiro) e conta com o filtro drilldown de Irrigação também em Indicadores, Alertas e Mapa em tela cheia, além de badges de regime hídrico nos cards do Planejamento, linhas do Cockpit e detalhes do Mapa.",
      },
      {
        categoria: "melhoria",
        modulo: "Integrações API & Plataforma",
        titulo: "Suporte completo a talhões de Sequeiro e Gotejamento nas integrações e padronização de nomenclatura",
        descricao:
          "Removidas as travas legadas que ignoravam códigos fora do padrão de pivô na importação e corrigida a normalização na conciliação (Merge) para evitar colisão entre talhões de sequeiro e pivôs. Toda a plataforma (títulos de abas, telas, modais, tooltips e mensagens) foi padronizada para 'Cockpit Agrícola' e 'Talhão / Talhão Físico'.",
      },
      {
        categoria: "novidade",
        modulo: "Cockpit & Planejamento",
        titulo: "Filtro hierárquico (drilldown) de Irrigação em Cockpit, Planejamento e Talhões",
        descricao:
          "Disponibilizado filtro unificado em árvore (Irrigado › Pivô / Gotejamento, Sequeiro e Não informado) com contagem dinâmica nas telas de Cockpit (sincronizando Cronograma e Mapa), Planejamento Agrícola, Talhão Físico e Talhão.",
      },
      {
        categoria: "novidade",
        modulo: "Talhões",
        titulo: "Campos Condição de Irrigação e Tipo de Irrigação nos talhões físico e lógico",
        descricao:
          "Adicionados os campos Condição de Irrigação (Sequeiro / Irrigado) e Tipo de Irrigação (Pivô / Gotejamento) no cadastro, visualização, duplicação, listagem e filtros de Talhão Físico e Talhão. Quando marcado como Sequeiro, o Tipo de Irrigação é automaticamente bloqueado e limpo; ao vincular um Talhão Físico em um novo Talhão, a classificação é herdada automaticamente como sugestão.",
      },
      {
        categoria: "melhoria",
        modulo: "Integrações API",
        titulo: "Mapeamento e conciliação de Condição e Tipo de Irrigação via API",
        descricao:
          "Os novos campos de condição e tipo de irrigação foram disponibilizados no mapeamento de payload, no fluxo de conciliação (Merge) e nas regras automáticas das integrações de Talhão Físico e Talhão.",
      },
    ],
  },
  {
    versao: "1.6.0",
    data: "10/12/2026",
    titulo: "Vigência e Histórico Temporal de Talhões Físicos e Subdivisões",
    resumo:
      "Controle completo do ciclo de vida dos talhões ao longo do tempo — criação, redimensionamento, alteração de KML, novas divisões e encerramento — refletindo com fidelidade no Planejamento, Cockpit e Mapa Georreferenciado.",
    alteracoes: [
      {
        categoria: "melhoria",
        modulo: "Planejamento",
        titulo: "Múltiplos grupos e usuários por regra nas Permissões Específicas",
        descricao:
          "Na aba 'Alteração & Campos' das Permissões Específicas do Planejamento, agora é possível vincular vários grupos e/ou usuários simultaneamente na mesma regra (e editar esses vínculos depois), evitando recriar a mesma configuração um por um.",
      },
      {
        categoria: "melhoria",
        modulo: "Integrações API",
        titulo: "Padronização de nomenclatura de integrações externas",
        descricao:
          "Removidas as menções fixas a um sistema específico nos botões, modais, avisos e textos de integração do sistema, padronizando toda a interface para 'Sincronização' e 'API externa'.",
      },
      {
        categoria: "melhoria",
        modulo: "Auditoria",
        titulo: "Consulta e paginação completa sem limite nos Logs de Alterações e Acessos",
        descricao:
          "As abas Log de Alterações e Log de Acesso agora consultam, filtram e paginam diretamente no servidor de forma independente, exibindo os totais reais do banco nos indicadores e permitindo pesquisar qualquer período do histórico completo (removendo o limite anterior de 1.000 registros na tela).",
      },
      {
        categoria: "seguranca",
        modulo: "Administração",
        titulo: "Permissão dedicada de Sincronização nos Grupos de Acesso",
        descricao:
          "A matriz de permissões por tela nos Grupos de Acesso agora conta com a coluna 'Sincronizar', permitindo liberar ou restringir individualmente quem pode executar sincronizações via API externa em Planejamento, Safras, Fazendas, Talhão Físico, Talhão, Culturas, Variedades e Parceiros (com bloqueio aplicado também no servidor).",
      },
      {
        categoria: "correcao",
        modulo: "Administração & Auditoria",
        titulo: "Correção de erro 500 ao clonar grupos de permissão",
        descricao:
          "Corrigido o registro de auditoria ao copiar grupos de acesso (que excedia o limite de caracteres da coluna de ação no banco após criar o grupo), adicionando também proteção automática para evitar erros semelhantes em outros eventos de auditoria e nomes longos de cópia.",
      },
      {
        categoria: "correcao",
        modulo: "Cockpit",
        titulo: "Precedência das datas realizadas sobre as previstas nas barras do cronograma",
        descricao:
          "As barras do cronograma no Cockpit, o cálculo de duração exibido no card/tooltip e a visibilidade no período agora priorizam sempre as datas realizadas de plantio e colheita (usando as previstas apenas quando não houver data realizada), alinhadas às janelas livres e à ordenação.",
      },
      {
        categoria: "novidade",
        modulo: "Talhões",
        titulo: "Histórico de vigências por Talhão Físico e Talhão (Subdivisão)",
        descricao:
          "Agora cada talhão possui controle de data de início e fim de vigência, além de linha do tempo de versões de área e KML. Ao editar área ou KML, é possível escolher entre corrigir a vigência atual ou criar uma nova vigência preservando a versão anterior até o dia anterior.",
      },
      {
        categoria: "novidade",
        modulo: "Talhões",
        titulo: "Encerramento em cascata, reativação e consulta histórica na data",
        descricao:
          "Os cadastros de Talhão Físico e Talhão ganharam filtros rápidos de status (Vigentes, Futuros, Encerrados e Todos), consulta por data de referência, encerramento com opção de desativar subdivisões vinculadas na mesma data (alertando sobre planejamentos futuros) e reativação em novo período.",
      },
      {
        categoria: "seguranca",
        modulo: "Planejamento",
        titulo: "Validação de vigência na criação de planejamentos",
        descricao:
          "A tela de Planejamento passa a exibir apenas talhões vigentes para o período da safra selecionada (mantendo visíveis os que já possuem histórico) e bloqueia a inclusão de novos plantios em datas fora da vigência do talhão ou subdivisão.",
      },
      {
        categoria: "melhoria",
        modulo: "Cockpit & Mapa",
        titulo: "Cronograma e viagem no tempo no Mapa alinhados à vigência",
        descricao:
          "No Cockpit, a opção 'Mostrar sem planejamento' exibe somente talhões vigentes na janela de meses selecionada. No Mapa Georreferenciado, ao viajar para datas passadas ou futuras, são exibidos automaticamente os polígonos, áreas e divisões vigentes naquela data.",
      },
    ],
  },
  {
    versao: "1.5.0",
    data: "10/12/2026",
    titulo: "Integrações Inteligentes: Merge, Regras Automáticas e Parâmetros Query",
    resumo:
      "Evolução completa no motor de integrações API com fluxo assistido de conciliação, regras condicionais automáticas e suporte a parâmetros Query dinâmicos em requisições GET.",
    alteracoes: [
      {
        categoria: "correcao",
        modulo: "Cockpit",
        titulo: "Remoção de linhas vazias geradas por planejamentos fora do período",
        descricao:
          "Corrigido o cálculo de faixas no cronograma do Cockpit para alocar altura apenas aos planejamentos visíveis no período filtrado, eliminando linhas vazias e quadros de janela livre esticados causados por ciclos de períodos antigos.",
      },
      {
        categoria: "correcao",
        modulo: "Cockpit & Integrações",
        titulo: "Cálculo automático de previsão de colheita na API e proteção contra NaNd",
        descricao:
          "Ao incluir planejamentos via integração API sem data de colheita prevista, o sistema agora calcula automaticamente a previsão usando os dias de ciclo (Variedade → Cultura → Parâmetro do sistema) ou a colheita real, e o Cockpit trata corretamente registros já existentes sem data prevista sem exibir 'NaNd'.",
      },
      {
        categoria: "novidade",
        modulo: "Ciclos & Planejamento",
        titulo: "Cor personalizada no cadastro de Ciclos",
        descricao:
          "Agora é possível definir uma cor de identificação para cada ciclo agrícola (com o mesmo seletor visual do cadastro de Parceiros), refletindo automaticamente no destaque dos agrupamentos por ciclo na tela de Planejamento.",
      },
      {
        categoria: "melhoria",
        modulo: "Integrações API",
        titulo: "Visualização mais clara de novos registros e alterações no Merge",
        descricao:
          "A tela de conciliação foi ampliada, abre filtrada nos itens pendentes (novos, alterados e possíveis vínculos), exibe indicadores clicáveis de quais campos serão alterados com suas quantidades, mostra o resumo De → Para direto no card, permite confirmar cada registro individualmente e oculta selos de regras automáticas quando o valor já coincide com o cadastro.",
      },
      {
        categoria: "novidade",
        modulo: "Plataforma",
        titulo: "Tela Sobre & Novidades",
        descricao:
          "Nova tela acessível no menu lateral com informações institucionais da plataforma, status de conectividade e histórico pesquisável de novidades por versão liberada.",
      },
      {
        categoria: "novidade",
        modulo: "Integrações API",
        titulo: "Parâmetros Query (GET) fixos ou solicitados na sincronização",
        descricao:
          "Agora é possível configurar parâmetros de consulta na URL além dos Headers, escolhendo entre valor fixo ou solicitação ao usuário no momento da sincronização (com tipo Texto, Data ou Número, valor padrão e obrigatoriedade).",
      },
      {
        categoria: "novidade",
        modulo: "Integrações API",
        titulo: "Regras automáticas de alteração (SE ... ENTÃO ...)",
        descricao:
          "Permite definir regras ordenadas por prioridade para atualizar campos automaticamente durante a integração (ex.: alterar o status para Colhido quando a Data de Colheita Real for menor ou igual a HOJE), com múltiplas condições combinadas.",
      },
      {
        categoria: "novidade",
        modulo: "Integrações API",
        titulo: "Fluxo de Confirmação e Merge para todas as entidades",
        descricao:
          "Cada API pode operar em Inclusão/Atualização Direta ou Fluxo de Confirmação (Merge), com busca inteligente de correspondências (incluindo vinculação de cadastros manuais sem ID Externo), comparação lado a lado e bloqueio rígido dos campos não permitidos.",
      },
      {
        categoria: "seguranca",
        modulo: "Auditoria",
        titulo: "Justificativa obrigatória integrada ao Merge",
        descricao:
          "Alterações aplicadas via Merge em campos monitorados no Log de Alterações passam automaticamente pela solicitação de justificativa antes de confirmar o lote.",
      },
    ],
  },
  {
    versao: "1.4.0",
    data: "09/12/2026",
    titulo: "Permissões Granulares no Planejamento e Visualização Flexível no Cockpit",
    resumo:
      "Controle fino de permissões por status e campo na tela de Planejamento, filtro múltiplo de status e visualização desagrupada no Cockpit.",
    alteracoes: [
      {
        categoria: "seguranca",
        modulo: "Planejamento",
        titulo: "Permissões específicas por status e por campo",
        descricao:
          "Administradores podem definir, por grupo ou usuário, quem pode incluir, alterar (escolhendo exatamente quais campos e status de destino) e excluir planejamentos em cada status, sempre respeitando as permissões base do grupo.",
      },
      {
        categoria: "melhoria",
        modulo: "Planejamento",
        titulo: "Filtro múltiplo por status operacionais",
        descricao:
          "Adicionado seletor multi-opção de status (Rascunho, Planejado, Plantado, Colhido e Cancelado) na barra de filtros da tela de Planejamento.",
      },
      {
        categoria: "melhoria",
        modulo: "Cockpit",
        titulo: "Opção para agrupar ou desagrupar por Fazenda",
        descricao:
          "Novo interruptor 'Agrupar por Fazenda' no Cockpit: desmarcado, exibe todos os talhões em ordenação global com o nome da fazenda abaixo de cada pivô.",
      },
      {
        categoria: "melhoria",
        modulo: "Administração",
        titulo: "Padronização de nomenclatura e Dias de Ciclo nas integrações",
        descricao:
          "Termos unificados para 'Fazenda' em todo o sistema, menu renomeado para 'Administração' e suporte ao campo Dias de Ciclo nas integrações de Culturas e Variedades.",
      },
    ],
  },
  {
    versao: "1.3.0",
    data: "02/12/2026",
    titulo: "Ordenação Avançada no Cockpit e nas Tabelas",
    resumo:
      "Mais agilidade na leitura do cronograma operacional com critérios de ordenação crescentes e decrescentes em pivôs, subdivisões e listagens.",
    alteracoes: [
      {
        categoria: "novidade",
        modulo: "Cockpit",
        titulo: "Ordenação dinâmica (ASC / DESC) no cronograma",
        descricao:
          "Permite ordenar talhões e subdivisões por Nome do Talhão, Tamanho (ha), Data de Plantio (menor data no período) e Data de Colheita (maior data no período).",
      },
      {
        categoria: "melhoria",
        modulo: "Cadastros",
        titulo: "Ordenação clicável nas colunas das tabelas",
        descricao:
          "Todas as tabelas de cadastro e modais de sincronização passaram a contar com ordenação rápida ao clicar nos cabeçalhos das colunas.",
      },
    ],
  },
  {
    versao: "1.2.0",
    data: "01/12/2026",
    titulo: "Justificativa de Alterações e Timeline de Histórico",
    resumo:
      "Rastreabilidade completa das modificações críticas realizadas nos cadastros e atualização da identidade visual do Cockpit Agrícola.",
    alteracoes: [
      {
        categoria: "novidade",
        modulo: "Auditoria",
        titulo: "Configuração de justificativa obrigatória por campo",
        descricao:
          "No Log de Alterações é possível marcar quais campos exigem justificativa do usuário ao serem modificados, com opção de exigir apenas quando já havia conteúdo anterior.",
      },
      {
        categoria: "novidade",
        modulo: "Planejamento",
        titulo: "Ícone de Histórico (Timeline) direto no planejamento",
        descricao:
          "Acesso rápido em cada planejamento para visualizar a linha do tempo de todas as alterações, valores anteriores/novos, autor e justificativa registrada.",
      },
      {
        categoria: "melhoria",
        modulo: "Identidade Visual",
        titulo: "Padronização de marca Cockpit Agrícola",
        descricao:
          "Atualização do nome do sistema, favicon em folha verde e rodapé institucional com link oficial do Grupo Farroupilha na tela de login.",
      },
    ],
  },
  {
    versao: "1.1.0",
    data: "30/11/2026",
    titulo: "Alertas de Sobreposição, Ciclo de Culturas e Grupos de Acesso",
    resumo:
      "Reforço nas validações agronômicas de datas e evolução do controle de permissões baseado integralmente em grupos.",
    alteracoes: [
      {
        categoria: "novidade",
        modulo: "Planejamento",
        titulo: "Alertas de conflito de colheita e validação de dias de ciclo",
        descricao:
          "Aviso automático quando existe planejamento com colheita posterior ao início de um novo plantio e verificação do parâmetro de dias de ciclo entre plantio e colheita.",
      },
      {
        categoria: "melhoria",
        modulo: "Alertas",
        titulo: "Filtro de Safra na central de alertas",
        descricao:
          "Adicionado filtro por safra para facilitar o acompanhamento das pendências e conflitos operacionais de cada ciclo produtivo.",
      },
      {
        categoria: "seguranca",
        modulo: "Administração",
        titulo: "Grupos de acesso personalizados com cor e matriz dinâmica",
        descricao:
          "Permissões totalmente controladas pelo cadastro de Grupos (sem regras fixas em código) e identificação visual por cor em cada grupo de acesso.",
      },
    ],
  },
  {
    versao: "1.0.0",
    data: "27/11/2026",
    titulo: "Lançamento do Cockpit Agrícola",
    resumo:
      "Primeira versão operacional unificando cronograma de pivôs, mapa territorial georreferenciado, indicadores e gestão agrícola integrada.",
    alteracoes: [
      {
        categoria: "novidade",
        modulo: "Cockpit",
        titulo: "Cronograma Gantt de Pivôs e Modo Talhão Físico / Lógico",
        descricao:
          "Visualização dinâmica de safras, subdivisões, janelas livres entre ciclos e indicadores consolidados por fazenda, cultura e parceiro.",
      },
      {
        categoria: "novidade",
        modulo: "Mapa",
        titulo: "Mapa territorial georreferenciado com histórico de divisões",
        descricao:
          "Visualização espacial de pivôs e subdivisões com suporte a importação KML/GeoJSON e acompanhamento histórico no mapa.",
      },
      {
        categoria: "novidade",
        modulo: "Plataforma",
        titulo: "Cadastros mestres, Microsoft 365 e integrações externas",
        descricao:
          "Gestão de Fazendas, Talhões, Safras, Ciclos, Culturas, Variedades, Parceiros e Planejamentos com autenticação Microsoft 365, escopo RBAC por fazenda e sincronização via API.",
      },
    ],
  },
];

export const APP_INFO = {
  nome: "Cockpit Agrícola",
  subtitulo: "Plataforma de Gestão e Planejamento Operacional de Pivôs e Talhões",
  organizacao: "Grupo Farroupilha",
  siteUrl: "https://www.grupofarroupilha.com/",
  versaoAtual: APP_RELEASES[0]?.versao || "1.0.0",
  dataUltimaVersao: APP_RELEASES[0]?.data || "",
  totalVersoes: APP_RELEASES.length,
};

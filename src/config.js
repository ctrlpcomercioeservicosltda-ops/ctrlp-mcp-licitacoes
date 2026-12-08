// Configuracao da CTRLP. Valores marcados PROVISORIO aguardam definicao da empresa.

export const UF_PADRAO = 'MA';

// Codigos de modalidade do PNCP (Manual API Consultas v1.0).
export const MODALIDADES = {
  1: 'Leilão - Eletrônico', 2: 'Diálogo Competitivo', 3: 'Concurso',
  4: 'Concorrência - Eletrônica', 5: 'Concorrência - Presencial',
  6: 'Pregão - Eletrônico', 7: 'Pregão - Presencial', 8: 'Dispensa de Licitação',
  9: 'Inexigibilidade', 10: 'Manifestação de Interesse', 11: 'Pré-qualificação',
  12: 'Credenciamento', 13: 'Leilão - Presencial',
};

// Buscadas por padrao (credenciamento, leilao e concurso ficam de fora).
export const MODALIDADES_PADRAO = [6, 8, 4, 7, 5];

// Palavras por segmento (proposta inicial, a CTRLP revisa). Comparacao sem acentos e sem maiusculas.
export const SEGMENTOS = {
  'Alimentação': ['generos alimenticios', 'merenda', 'alimentacao escolar', 'hortifruti', 'hortifrutigranjeiros', 'carnes', 'cesta basica', 'lanche', 'refeic', 'alimentos', 'polpa de fruta', 'agua mineral'],
  'Materiais de limpeza': ['material de limpeza', 'materiais de limpeza', 'higiene', 'saneante', 'descartave', 'copa e cozinha', 'produtos de limpeza'],
  'Materiais de construção': ['material de construcao', 'materiais de construcao', 'material eletrico', 'materiais eletricos', 'hidraulic', 'cimento', 'ferragens', 'tintas', 'madeira', 'agregados'],
  'Engenharia e construção civil': ['obra', 'reforma', 'construcao de', 'pavimentacao', 'estradas vicinais', 'drenagem', 'ampliacao', 'engenharia', 'recuperacao de estrada'],
  'Serviços técnicos e manutenção': ['manutencao predial', 'manutencao preventiva', 'manutencao corretiva', 'conservacao', 'limpeza urbana', 'rocagem', 'capina', 'manutencao de'],
};

// PROVISORIO: regra de prioridade alta. Trocar quando a CTRLP definir N e X.
export const PRIORIDADE = {
  diasAteSessaoAlta: 7,        // N provisorio
  valorMinimoAlta: null,       // X provisorio: null = criterio de valor desligado
};

// PROVISORIO: municipios prioritarios (codigos IBGE). Vazio = todo o estado.
export const MUNICIPIOS_PRIORITARIOS = [];

// Seguranca
export const HOSTS_PERMITIDOS = ['pncp.gov.br', 'dadosabertos.compras.gov.br'];
export const LIMITE_CHAMADAS_POR_MINUTO = 12;
export const TIMEOUT_MS = 20000;
export const TAMANHO_MAX_PDF_BYTES = 15 * 1024 * 1024;
export const TAMANHO_MAX_TEXTO = 120000;

export const PNCP_CONSULTA = 'https://pncp.gov.br/api/consulta';
export const PNCP_API = 'https://pncp.gov.br/api/pncp';
export const COMPRAS_DADOS = 'https://dadosabertos.compras.gov.br';

// Portais que a CTRLP mais acompanha (pedido de 08/12/2026). Identificados no PNCP
// pelo campo usuarioNome (sistema que publicou) OU pelo dominio de linkSistemaOrigem,
// porque um processo pode rodar num portal e ser publicado por outro sistema.
// Nomes observados em respostas reais da API de consulta do PNCP (UF=MA).
export const PORTAIS = {
  pcp: { nome: 'Portal de Compras Públicas', usuarios: ['ecustomize'], dominios: ['portaldecompraspublicas.com.br'] },
  comprasgov: { nome: 'Compras.gov.br', usuarios: ['compras.gov.br'], dominios: ['compras.gov.br', 'comprasnet.gov.br', 'cnetmobile.estaleiro.serpro.gov.br'] },
  bnc: { nome: 'BNC – Bolsa Nacional de Compras', usuarios: ['bolsa nacional de compras', 'bnc'], dominios: ['bnccompras.com', 'bnc.org.br'] },
  licitanet: { nome: 'Licitanet', usuarios: ['licitanet'], dominios: ['licitanet.com.br'] },
};
export const PORTAIS_PADRAO = ['pcp', 'comprasgov', 'bnc', 'licitanet'];

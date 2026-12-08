# ctrlp-mcp-licitacoes

Servidor MCP **somente leitura** da CTRLP Comércio e Serviços LTDA. Consulta dados públicos do
PNCP e do Compras.gov.br para a Central de Licitações. Roda no Cloudflare Workers.

## O que ele faz e o que não faz

- Faz apenas requisições `GET` a `pncp.gov.br` e `dadosabertos.compras.gov.br`. Qualquer outro domínio é recusado no código.
- Não guarda senha, certificado ou login de portal. Não dá lances, não envia propostas, não acessa portais de disputa.
- Remove CPF e nome de fornecedor pessoa física antes de devolver dados (LGPD).
- Limita a 12 consultas por minuto por instância.
- Por padrão, mostra só os portais prioritários da CTRLP: Portal de Compras Públicas, Compras.gov.br, BNC e Licitanet (parâmetro `portais`; use `["todos"]` para ver tudo).
- Exige token (`Authorization: Bearer <token>`). Sem token configurado, recusa tudo.

## Ferramentas

| Ferramenta | Fonte |
| --- | --- |
| `buscar_propostas_abertas` | PNCP `GET /api/consulta/v1/contratacoes/proposta` |
| `buscar_publicacoes_recentes` | PNCP `GET /api/consulta/v1/contratacoes/publicacao` |
| `detalhar_contratacao` | PNCP `GET /api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}` |
| `listar_itens` | PNCP `GET .../itens` |
| `listar_documentos` | PNCP `GET .../arquivos` |
| `baixar_documento` | PNCP `GET .../arquivos/{sequencialDocumento}` (texto de PDF) |
| `historico_atas_contratos` | PNCP `GET /api/consulta/v1/atas` e `/v1/contratos` |
| `pesquisar_precos` | Compras.gov.br `modulo-pesquisapreco/1_consultarMaterial` e `3_consultarServico` |

## Configuração da CTRLP

Tudo fica em `src/config.js`. Valores **provisórios** aguardando a CTRLP:

- `PRIORIDADE.diasAteSessaoAlta` = 7 (N)
- `PRIORIDADE.valorMinimoAlta` = `null` (X; desligado)
- `MUNICIPIOS_PRIORITARIOS` = vazio (todo o Maranhão)
- `SEGMENTOS`: lista inicial de palavras por segmento

## Testes

```
npm install
npm test
```

Os testes usam respostas simuladas. O teste ao vivo contra o PNCP é feito na Etapa 3.

## Publicação (feita pela CTRLP ou com autorização dela)

1. Criar conta gratuita na Cloudflare.
2. `npx wrangler login`
3. Gerar um token longo (mínimo 32 caracteres), por exemplo `openssl rand -hex 32`, e cadastrá-lo:
   `npx wrangler secret put MCP_TOKEN`
4. `npx wrangler deploy` (mostra a URL, algo como `https://ctrlp-mcp-licitacoes.<conta>.workers.dev`).
5. No Claude: Personalizar > Conectores > Adicionar conector personalizado. URL: `<url>/mcp`.
   Informe o token como credencial no cabeçalho. Nunca cole o token na conversa.

## Limites conhecidos

- A API do PNCP não filtra por palavra-chave; o filtro é feito aqui, no texto do objeto.
- No plano gratuito do Workers (10 ms de CPU por chamada), PDFs grandes podem não ter o texto extraído; nesse caso a ferramenta devolve o link. O plano pago (US$ 5/mês) resolve.
- O limitador de 12/min vale por instância do Worker, não globalmente.

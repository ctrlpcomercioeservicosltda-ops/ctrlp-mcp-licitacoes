import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { _resetLimitador, validarUrl, consultar } from '../src/http.js';
import { POR_NOME, lerNumeroControle } from '../src/ferramentas.js';
import { classificar } from '../src/filtros.js';
import { anonimizar } from '../src/privacidade.js';

const TOKEN = 'x'.repeat(40);
const ENV = { MCP_TOKEN: TOKEN };
let chamadas; const fetchOriginal = globalThis.fetch;

function mockFetch(responder) {
  chamadas = [];
  globalThis.fetch = async (url, opts = {}) => { chamadas.push({ url: String(url), method: opts.method }); return responder(String(url), opts); };
}
const jsonResp = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
const rpc = (method, params, id = 1) => new Request('https://exemplo.workers.dev/mcp', {
  method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
});

beforeEach(() => _resetLimitador());
afterEach(() => { globalThis.fetch = fetchOriginal; });

const AGORA = new Date('2026-12-08T12:00:00Z');
const REG = (o) => ({
  numeroControlePNCP: '35101369000175-1-000060/2025', objetoCompra: 'Aquisição de gêneros alimentícios para merenda escolar',
  valorTotalEstimado: 100000, dataEncerramentoProposta: '2026-12-12T09:00:00', modalidadeNome: 'Pregão - Eletrônico',
  orgaoEntidade: { razaoSocial: 'MUNICIPIO X' }, unidadeOrgao: { municipioNome: 'X', ufSigla: 'MA', codigoIbge: '2100000' },
  linkSistemaOrigem: 'www.licitanet.com.br', ...o,
});

test('sem token: 401', async () => {
  const r = await worker.fetch(new Request('https://e.dev/mcp', { method: 'POST', body: '{}' }), ENV);
  assert.equal(r.status, 401);
});
test('token errado: 401', async () => {
  const req = new Request('https://e.dev/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + 'y'.repeat(40) }, body: '{}' });
  assert.equal((await worker.fetch(req, ENV)).status, 401);
});
test('servidor sem token configurado recusa tudo', async () => {
  assert.equal((await worker.fetch(rpc('ping', {}), {})).status, 401);
});
test('initialize e tools/list: 8 ferramentas, todas somente leitura', async () => {
  const ini = await (await worker.fetch(rpc('initialize', { protocolVersion: '2025-06-18' }), ENV)).json();
  assert.equal(ini.result.protocolVersion, '2025-06-18');
  const lista = await (await worker.fetch(rpc('tools/list', {}), ENV)).json();
  assert.equal(lista.result.tools.length, 8);
  for (const t of lista.result.tools) { assert.equal(t.annotations.readOnlyHint, true); assert.equal(t.annotations.destructiveHint, false); }
});
test('notificação devolve 202', async () => {
  const req = new Request('https://e.dev/mcp', { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  assert.equal((await worker.fetch(req, ENV)).status, 202);
});

test('domínios fora da lista e HTTP são recusados', () => {
  assert.throws(() => validarUrl('https://exemplo.com/x'), /Domínio não permitido/);
  assert.throws(() => validarUrl('http://pncp.gov.br/x'), /HTTPS/);
  assert.throws(() => validarUrl('https://pncp.gov.br.evil.com/x'), /Domínio não permitido/);
  assert.ok(validarUrl('https://pncp.gov.br/api/consulta/v1/contratos'));
});
test('redirecionamento para outro domínio é recusado', async () => {
  mockFetch(() => new Response(null, { status: 302, headers: { location: 'https://malicioso.com/' } }));
  await assert.rejects(consultar('https://pncp.gov.br/api/x'), /Domínio não permitido/);
});
test('somente GET é usado', async () => {
  mockFetch(() => jsonResp({ data: [], totalPaginas: 1 }));
  await POR_NOME.buscar_propostas_abertas.executar({}, AGORA);
  assert.ok(chamadas.length > 0);
  assert.ok(chamadas.every((c) => c.method === 'GET'));
});
test('busca padrão: MA, modalidades 6,8,4,7,5, sem credenciamento', async () => {
  mockFetch(() => jsonResp({ data: [], totalPaginas: 1 }));
  await POR_NOME.buscar_propostas_abertas.executar({}, AGORA);
  const mods = chamadas.map((c) => new URL(c.url).searchParams.get('codigoModalidadeContratacao'));
  assert.deepEqual(mods, ['6', '8', '4', '7', '5']);
  for (const c of chamadas) {
    const u = new URL(c.url);
    assert.equal(u.searchParams.get('uf'), 'MA');
    assert.equal(u.pathname, '/api/consulta/v1/contratacoes/proposta');
    assert.equal(u.searchParams.get('dataFinal'), '20270308');
  }
});
test('classificação: alta, média e baixa', async () => {
  mockFetch((url) => new URL(url).searchParams.get('codigoModalidadeContratacao') === '6'
    ? jsonResp({ totalPaginas: 1, data: [
      REG({}),
      REG({ numeroControlePNCP: '35101369000175-1-000061/2025', dataEncerramentoProposta: '2027-01-30T09:00:00' }),
      REG({ numeroControlePNCP: '35101369000175-1-000062/2025', objetoCompra: 'Credenciamento de médicos psiquiatras' }),
    ] })
    : new Response(null, { status: 204 }));
  const r = await POR_NOME.buscar_propostas_abertas.executar({}, AGORA);
  assert.deepEqual(r.porPrioridade, { alta: 1, media: 1, baixa: 1 });
  assert.equal(r.oportunidades[0].prioridade, 'alta');
  assert.equal(r.oportunidades[0].linkPNCP, 'https://pncp.gov.br/app/editais/35101369000175/2025/60');
  assert.equal(r.oportunidades[0].linkSistemaOrigem, 'www.licitanet.com.br');
  const s = await POR_NOME.buscar_propostas_abertas.executar({ somenteCompativeis: true }, AGORA);
  assert.equal(s.totalDevolvido, 2);
});
test('classificar reconhece texto sem acento e com maiúsculas', () => {
  assert.equal(classificar(REG({ objetoCompra: 'AQUISICAO DE MATERIAL DE LIMPEZA', dataEncerramentoProposta: '2027-06-01' }), AGORA).prioridade, 'media');
});
test('HTTP 204 vira lista vazia, não erro', async () => {
  mockFetch(() => new Response(null, { status: 204 }));
  const r = await POR_NOME.buscar_publicacoes_recentes.executar({}, AGORA);
  assert.equal(r.totalEncontrado, 0); assert.deepEqual(r.avisos, []);
});
test('HTTP 429 vira aviso legível', async () => {
  mockFetch(() => new Response('<html>', { status: 429 }));
  const r = await POR_NOME.buscar_propostas_abertas.executar({ modalidades: [6] }, AGORA);
  assert.match(r.avisos[0], /429/);
});
test('limite de 12 chamadas por minuto', async () => {
  mockFetch(() => jsonResp({}));
  for (let i = 0; i < 12; i++) await consultar('https://pncp.gov.br/api/x');
  await assert.rejects(consultar('https://pncp.gov.br/api/x'), /12 consultas por minuto/);
});
test('número de controle PNCP', () => {
  assert.deepEqual(lerNumeroControle('00509968000148-1-003504/2024'), { cnpj: '00509968000148', sequencial: 3504, ano: 2024 });
  assert.throws(() => lerNumeroControle('abc'), /inválido/);
});
test('rotas de detalhe, itens e documentos', async () => {
  mockFetch(() => jsonResp([]));
  const n = '00509968000148-1-003504/2024';
  await POR_NOME.detalhar_contratacao.executar({ numeroControlePNCP: n });
  await POR_NOME.listar_itens.executar({ numeroControlePNCP: n });
  await POR_NOME.listar_documentos.executar({ numeroControlePNCP: n });
  assert.equal(new URL(chamadas[0].url).pathname, '/api/pncp/v1/orgaos/00509968000148/compras/2024/3504');
  assert.equal(new URL(chamadas[1].url).pathname, '/api/pncp/v1/orgaos/00509968000148/compras/2024/3504/itens');
  assert.equal(new URL(chamadas[2].url).pathname, '/api/pncp/v1/orgaos/00509968000148/compras/2024/3504/arquivos');
});
test('baixar_documento: PDF vira texto; ZIP devolve só link', async () => {
  mockFetch(() => new Response(new TextEncoder().encode('%PDF-1.4 conteudo'), { status: 200 }));
  const r = await POR_NOME.baixar_documento.executar({ numeroControlePNCP: '00509968000148-1-003504/2024', sequencialDocumento: 1 }, null,
    { extrairTextoPdf: async () => ({ paginas: 3, texto: 'EDITAL DE PREGÃO' }) });
  assert.equal(r.texto, 'EDITAL DE PREGÃO'); assert.equal(r.paginas, 3);
  _resetLimitador();
  mockFetch(() => new Response(new Uint8Array([0x50, 0x4b, 3, 4]), { status: 200 }));
  const z = await POR_NOME.baixar_documento.executar({ numeroControlePNCP: '00509968000148-1-003504/2024', sequencialDocumento: 2 });
  assert.equal(z.formato, 'zip'); assert.ok(!('texto' in z));
});
test('LGPD: CPF e nome de pessoa física são omitidos', () => {
  const out = anonimizar([{ niFornecedor: '12345678901', nomeRazaoSocialFornecedor: 'Fulano', valor: 10 },
    { niFornecedor: '12345678000199', nomeRazaoSocialFornecedor: 'Empresa LTDA' }, { obs: '123.456.789-01' }]);
  assert.equal(out[0].niFornecedor, '[pessoa física omitida]'); assert.equal(out[0].nomeRazaoSocialFornecedor, '[pessoa física omitida]');
  assert.equal(out[1].nomeRazaoSocialFornecedor, 'Empresa LTDA'); assert.equal(out[2].obs, '[CPF omitido]');
});
test('historico de contratos usa cnpjOrgao e anonimiza', async () => {
  mockFetch(() => jsonResp({ totalRegistros: 1, totalPaginas: 1, data: [{ niFornecedor: '12345678901', nomeRazaoSocialFornecedor: 'Fulano' }] }));
  const r = await POR_NOME.historico_atas_contratos.executar({ tipo: 'contratos', cnpjOrgao: '06.354.500/0001-08', dataInicial: '2026-01-01', dataFinal: '2026-12-01' });
  const u = new URL(chamadas[0].url);
  assert.equal(u.searchParams.get('cnpjOrgao'), '06354500000108'); assert.equal(u.searchParams.get('dataInicial'), '20260101');
  assert.equal(r.registros[0].nomeRazaoSocialFornecedor, '[pessoa física omitida]');
});
test('pesquisar_precos tenta a segunda grafia do módulo em 404', async () => {
  mockFetch((url) => url.includes('modulo-pesquisapreco') ? new Response('', { status: 404 }) : jsonResp({ resultado: [{ precoUnitario: 5 }], totalRegistros: 1 }));
  const r = await POR_NOME.pesquisar_precos.executar({ tipo: 'material', codigoItemCatalogo: 123, estado: 'ma' });
  assert.equal(chamadas.length, 2); assert.match(chamadas[1].url, /modulo-pesquisa-preco\/1_consultarMaterial/);
  assert.equal(new URL(chamadas[1].url).searchParams.get('estado'), 'MA'); assert.equal(r.registros[0].precoUnitario, 5);
});
test('ferramenta com entrada inválida devolve isError legível', async () => {
  const r = await (await worker.fetch(rpc('tools/call', { name: 'detalhar_contratacao', arguments: { numeroControlePNCP: 'x' } }), ENV)).json();
  assert.equal(r.result.isError, true); assert.match(r.result.content[0].text, /inválido/);
});

import { identificarPortal } from '../src/filtros.js';

// Valores observados em respostas reais da API do PNCP (UF=MA).
test('identifica os 4 portais prioritários', () => {
  assert.equal(identificarPortal({ usuarioNome: 'ECustomize Consultoria em Software S.A', linkSistemaOrigem: 'https://portaldecompraspublicas.com.br/processos/MA/x' }), 'pcp');
  assert.equal(identificarPortal({ usuarioNome: 'Compras.gov.br', linkSistemaOrigem: null }), 'comprasgov');
  assert.equal(identificarPortal({ usuarioNome: 'Compras.gov.br', linkSistemaOrigem: 'https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/x' }), 'comprasgov');
  assert.equal(identificarPortal({ usuarioNome: 'Bolsa Nacional De Compras - BNC', linkSistemaOrigem: 'https://bnccompras.com/x' }), 'bnc');
  assert.equal(identificarPortal({ usuarioNome: 'Licitanet Licitações Eletrônicas LTDA', linkSistemaOrigem: 'https://portal.licitanet.com.br/acesso-visitante/x' }), 'licitanet');
  // Publicado por outro sistema, mas a disputa roda no Licitanet: vale o link.
  assert.equal(identificarPortal({ usuarioNome: 'STARTGOV SOLUCOES EM TECNOLOGIA LTDA', linkSistemaOrigem: 'www.licitanet.com.br' }), 'licitanet');
  assert.equal(identificarPortal({ usuarioNome: 'Licitações-E BB', linkSistemaOrigem: 'https://licitacoes-e2.bb.com.br/x' }), null);
  assert.equal(identificarPortal({ usuarioNome: 'AZ INFORMATICA LTDA', linkSistemaOrigem: null }), null);
  assert.equal(identificarPortal({ usuarioNome: 'Município de Açailândia', linkSistemaOrigem: '' }), null);
});
test('filtro padrão devolve só os 4 portais; "todos" devolve tudo', async () => {
  const dados = { totalPaginas: 1, data: [
    REG({ numeroControlePNCP: '11111111000111-1-000001/2026', usuarioNome: 'Licitanet Licitações Eletrônicas LTDA' }),
    REG({ numeroControlePNCP: '11111111000111-1-000002/2026', usuarioNome: 'Licitações-E BB', linkSistemaOrigem: 'https://licitacoes-e2.bb.com.br/x' }),
    REG({ numeroControlePNCP: '11111111000111-1-000003/2026', usuarioNome: 'Bolsa Nacional De Compras - BNC', linkSistemaOrigem: 'https://bnccompras.com/x' }),
  ] };
  mockFetch(() => jsonResp(dados));
  const r = await POR_NOME.buscar_propostas_abertas.executar({ modalidades: [6] }, AGORA);
  assert.equal(r.totalEncontrado, 3); assert.equal(r.totalDevolvido, 2);
  assert.deepEqual(r.encontradosPorPortal, { 'Licitanet': 1, 'Outro': 1, 'BNC – Bolsa Nacional de Compras': 1 });
  _resetLimitador(); mockFetch(() => jsonResp(dados));
  const t = await POR_NOME.buscar_propostas_abertas.executar({ modalidades: [6], portais: ['todos'] }, AGORA);
  assert.equal(t.totalDevolvido, 3);
  _resetLimitador(); mockFetch(() => jsonResp(dados));
  const b = await POR_NOME.buscar_propostas_abertas.executar({ modalidades: [6], portais: ['bnc'] }, AGORA);
  assert.equal(b.totalDevolvido, 1); assert.equal(b.oportunidades[0].portalId, 'bnc');
  await assert.rejects(POR_NOME.buscar_propostas_abertas.executar({ portais: ['xyz'] }, AGORA), /Portal desconhecido/);
});

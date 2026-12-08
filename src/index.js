import { tratarMensagem } from './mcp.js';

// Comparacao em tempo constante para o token.
function tokenValido(recebido, esperado) {
  if (!esperado || esperado.length < 32) return false; // sem token configurado, nada funciona
  const a = new TextEncoder().encode(recebido ?? '');
  const b = new TextEncoder().encode(esperado);
  let dif = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) dif |= (a[i] ?? 0) ^ b[i];
  return dif === 0;
}

function json(corpo, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (u.pathname === '/' && request.method === 'GET') return new Response('ctrlp-mcp-licitacoes: servidor MCP somente leitura. Endpoint: /mcp', { status: 200 });
    if (u.pathname !== '/mcp') return new Response('Não encontrado', { status: 404 });

    const auth = request.headers.get('authorization') ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!tokenValido(token, env.MCP_TOKEN)) return json({ error: 'não autorizado' }, 401);

    if (request.method === 'GET') return new Response(null, { status: 405, headers: { allow: 'POST' } }); // sem stream SSE: servidor sem estado
    if (request.method === 'DELETE') return new Response(null, { status: 405 });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });

    let corpo;
    try { corpo = await request.json(); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } }, 400); }

    // Registro de uso sem dados pessoais nem argumentos livres.
    const log = (ev) => console.log(JSON.stringify({ quando: new Date().toISOString(), ...ev }));

    if (Array.isArray(corpo)) {
      const respostas = (await Promise.all(corpo.map((m) => tratarMensagem(m, { log })))).filter(Boolean);
      return respostas.length ? json(respostas) : new Response(null, { status: 202 });
    }
    const resp = await tratarMensagem(corpo, { log });
    return resp ? json(resp) : new Response(null, { status: 202 });
  },
};

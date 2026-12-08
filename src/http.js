import { HOSTS_PERMITIDOS, LIMITE_CHAMADAS_POR_MINUTO, TIMEOUT_MS } from './config.js';

// Limitador simples por instancia (janela deslizante de 60 s).
const chamadas = [];
export function _resetLimitador() { chamadas.length = 0; }

async function aguardarVaga(agora = Date.now) {
  for (;;) {
    const t = agora();
    while (chamadas.length && t - chamadas[0] >= 60000) chamadas.shift();
    if (chamadas.length < LIMITE_CHAMADAS_POR_MINUTO) { chamadas.push(t); return; }
    const espera = 60000 - (t - chamadas[0]);
    if (espera > TIMEOUT_MS) throw new ErroConsulta('Limite de 12 consultas por minuto atingido. Tente de novo em instantes.');
    await new Promise((r) => setTimeout(r, espera));
  }
}

export class ErroConsulta extends Error {}

export function validarUrl(url) {
  let u;
  try { u = new URL(url); } catch { throw new ErroConsulta('Endereço inválido.'); }
  if (u.protocol !== 'https:') throw new ErroConsulta('Somente HTTPS é permitido.');
  if (!HOSTS_PERMITIDOS.includes(u.hostname)) throw new ErroConsulta(`Domínio não permitido: ${u.hostname}`);
  return u;
}

// Unica porta de saida do servidor: somente GET, somente dominios da lista.
export async function consultar(url, { tipo = 'json' } = {}) {
  const u = validarUrl(url);
  await aguardarVaga();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let resp;
  try {
    resp = await fetch(u.toString(), {
      method: 'GET',
      headers: { accept: tipo === 'json' ? 'application/json' : '*/*' },
      redirect: 'manual',
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new ErroConsulta(e.name === 'AbortError' ? 'A fonte demorou demais para responder.' : 'Falha de rede ao consultar a fonte.');
  } finally { clearTimeout(timer); }

  if (resp.status >= 300 && resp.status < 400) {
    const destino = resp.headers.get('location');
    if (!destino) throw new ErroConsulta('Redirecionamento sem destino.');
    validarUrl(new URL(destino, u).toString()); // redirecionamento so para dominio permitido
    return consultar(new URL(destino, u).toString(), { tipo });
  }
  if (resp.status === 204) return { vazio: true, dados: null, status: 204 };
  if (resp.status === 429) throw new ErroConsulta('A fonte limitou as consultas (HTTP 429). Tente mais tarde.');
  if (!resp.ok) throw new ErroConsulta(`A fonte respondeu HTTP ${resp.status}.`);
  if (tipo === 'json') {
    const texto = await resp.text();
    if (!texto.trim()) return { vazio: true, dados: null, status: resp.status };
    try { return { vazio: false, dados: JSON.parse(texto), status: resp.status }; }
    catch { throw new ErroConsulta('A fonte devolveu uma resposta que não é JSON.'); }
  }
  return { vazio: false, resposta: resp, status: resp.status };
}

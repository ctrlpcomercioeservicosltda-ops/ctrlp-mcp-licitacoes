import { SEGMENTOS, PRIORIDADE, MUNICIPIOS_PRIORITARIOS, PORTAIS } from './config.js';

export function normalizar(t) {
  return String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function segmentosCompativeis(objeto) {
  const t = normalizar(objeto);
  const achados = [];
  for (const [seg, palavras] of Object.entries(SEGMENTOS)) {
    const hits = palavras.filter((p) => t.includes(p));
    if (hits.length) achados.push({ segmento: seg, palavras: hits });
  }
  return achados;
}

export function diasAte(dataIso, agora = new Date()) {
  if (!dataIso) return null;
  const d = new Date(dataIso);
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((d.getTime() - agora.getTime()) / 86400000);
}

// Regra da CTRLP. "media" aqui significa compativel; a analise do edital
// (Etapa 5) pode rebaixar ou elevar. Nada e descartado.
export function classificar(reg, agora = new Date()) {
  const segs = segmentosCompativeis(reg.objetoCompra);
  const dias = diasAte(reg.dataEncerramentoProposta, agora);
  const motivos = [];
  if (!segs.length) {
    return { prioridade: 'baixa', segmentos: [], diasAteEncerramento: dias, motivos: ['Objeto sem palavra dos segmentos da CTRLP: revisar manualmente.'] };
  }
  let alta = false;
  if (dias !== null && dias >= 0 && dias <= PRIORIDADE.diasAteSessaoAlta) {
    alta = true; motivos.push(`Encerra em ${dias} dia(s) (limite provisório: ${PRIORIDADE.diasAteSessaoAlta}).`);
  }
  const valor = Number(reg.valorTotalEstimado);
  if (PRIORIDADE.valorMinimoAlta !== null && valor >= PRIORIDADE.valorMinimoAlta) {
    alta = true; motivos.push(`Valor estimado acima de R$ ${PRIORIDADE.valorMinimoAlta}.`);
  }
  const ibge = reg?.unidadeOrgao?.codigoIbge;
  if (MUNICIPIOS_PRIORITARIOS.length && ibge && MUNICIPIOS_PRIORITARIOS.includes(String(ibge))) {
    motivos.push('Município prioritário.');
  }
  if (!alta) motivos.push('Compatível; exige análise do edital.');
  return { prioridade: alta ? 'alta' : 'media', segmentos: segs, diasAteEncerramento: dias, motivos };
}


function dominio(link) {
  const s = String(link ?? '').trim();
  if (!s) return '';
  try { return new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`).hostname.toLowerCase(); } catch { return ''; }
}

// Devolve o id do portal (pcp, comprasgov, bnc, licitanet) ou null.
// O link de origem tem precedencia: ele aponta onde a disputa acontece.
export function identificarPortal(reg) {
  const host = dominio(reg.linkSistemaOrigem ?? reg.linkProcessoEletronico);
  if (host) {
    for (const [id, p] of Object.entries(PORTAIS)) {
      if (p.dominios.some((d) => host === d || host.endsWith(`.${d}`))) return id;
    }
  }
  const usuario = normalizar(reg.usuarioNome);
  if (usuario) {
    for (const [id, p] of Object.entries(PORTAIS)) {
      if (p.usuarios.some((u) => (u.length <= 3 ? new RegExp(`\\b${u}\\b`).test(usuario) : usuario.includes(u)))) {
        // Se ha link de outro dominio, o processo roda em outro portal.
        if (host) return null;
        return id;
      }
    }
  }
  return null;
}

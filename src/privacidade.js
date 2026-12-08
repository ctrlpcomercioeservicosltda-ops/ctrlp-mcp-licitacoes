// LGPD: remove CPF e nome de fornecedor pessoa fisica antes de devolver ao Claude.
const CAMPOS_ID = ['niFornecedor', 'cpfCnpjFornecedor', 'niFornecedorSubContratado'];
const CAMPOS_NOME = ['nomeRazaoSocialFornecedor', 'nomeFornecedor', 'nomeRazaoSocialFornecedorSubContratado'];

function ehPessoaFisica(obj) {
  const tipo = String(obj.tipoPessoa ?? obj.tipoPessoaId ?? '').toUpperCase();
  if (tipo === 'PF') return true;
  return CAMPOS_ID.some((c) => typeof obj[c] === 'string' && obj[c].replace(/\D/g, '').length === 11);
}

export function anonimizar(valor) {
  if (Array.isArray(valor)) return valor.map(anonimizar);
  if (!valor || typeof valor !== 'object') return valor;
  const pf = ehPessoaFisica(valor);
  const out = {};
  for (const [k, v] of Object.entries(valor)) {
    if (pf && (CAMPOS_ID.includes(k) || CAMPOS_NOME.includes(k))) { out[k] = '[pessoa física omitida]'; continue; }
    if (typeof v === 'string' && /^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(v)) { out[k] = '[CPF omitido]'; continue; }
    out[k] = anonimizar(v);
  }
  return out;
}

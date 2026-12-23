const COMMON_PT_BR_CORRECTIONS = Object.freeze({
  nao: 'não',
  voce: 'você', voces: 'vocês',
  tambem: 'também',
  ja: 'já', ate: 'até',
  duvida: 'dúvida', duvidas: 'dúvidas',
  possivel: 'possível', impossivel: 'impossível',
  tecnico: 'técnico', tecnica: 'técnica', tecnicos: 'técnicos', tecnicas: 'técnicas',
  modulo: 'módulo', modulos: 'módulos',
  informacao: 'informação', informacoes: 'informações',
  solucao: 'solução', solucoes: 'soluções',
  situacao: 'situação', situacoes: 'situações',
  atencao: 'atenção',
  configuracao: 'configuração', configuracoes: 'configurações',
  usuario: 'usuário', usuarios: 'usuários',
  relatorio: 'relatório', relatorios: 'relatórios',
  numero: 'número', numeros: 'números',
  proximo: 'próximo', proxima: 'próxima', proximos: 'próximos', proximas: 'próximas',
  funcao: 'função', funcoes: 'funções',
  opcao: 'opção', opcoes: 'opções',
  manutencao: 'manutenção', correcao: 'correção',
  instalacao: 'instalação', atualizacao: 'atualização',
  endereco: 'endereço',
  pagina: 'página', codigo: 'código',
  automatico: 'automático', automatica: 'automática',
  rapido: 'rápido', rapida: 'rápida',
  ultima: 'última', ultimo: 'último',
  urgencia: 'urgência', experiencia: 'experiência',
  responsavel: 'responsável', nivel: 'nível',
  horario: 'horário', matricula: 'matrícula', matriculas: 'matrículas',
  validacao: 'validação', organizacao: 'organização',
  conexao: 'conexão', conexoes: 'conexões',
});

function normalizeWord(word) {
  return word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
}

function preserveCapitalization(original, replacement) {
  if (original === original.toLocaleUpperCase('pt-BR')) return replacement.toLocaleUpperCase('pt-BR');
  if (original[0] === original[0]?.toLocaleUpperCase('pt-BR')) {
    return replacement[0].toLocaleUpperCase('pt-BR') + replacement.slice(1);
  }
  return replacement;
}

/** Applies conservative, unambiguous Portuguese accent corrections while typing. */
export function autoCorrectPtBr(text) {
  return String(text ?? '').replace(/[\p{L}\p{M}]+/gu, (word) => {
    const replacement = COMMON_PT_BR_CORRECTIONS[normalizeWord(word)];
    return replacement ? preserveCapitalization(word, replacement) : word;
  });
}

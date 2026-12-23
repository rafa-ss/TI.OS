const COMMON_PT_BR_CORRECTIONS = Object.freeze({
  // Common accent omissions and safe keyboard transpositions.
  nao: 'não', tenpo: 'tempo', qeu: 'que',
  voce: 'você', voces: 'vocês',
  tambem: 'também',
  ja: 'já', ate: 'até', ola: 'olá',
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
  proximo: 'próximo', proxima: 'próxima', proximos: 'próximos', proximas: 'próximas',
  funcao: 'função', funcoes: 'funções',
  opcao: 'opção', opcoes: 'opções',
  manutencao: 'manutenção', correcao: 'correção',
  instalacao: 'instalação', atualizacao: 'atualização',
  endereco: 'endereço',
  codigo: 'código',
  automatico: 'automático', automatica: 'automática',
  rapido: 'rápido', rapida: 'rápida',
  ultima: 'última', ultimo: 'último',
  urgencia: 'urgência', experiencia: 'experiência',
  responsavel: 'responsável', nivel: 'nível',
  horario: 'horário',
  validacao: 'validação', organizacao: 'organização',
  conexao: 'conexão', conexoes: 'conexões',
  concersa: 'conversa', mensgem: 'mensagem', resposa: 'resposta',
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

/** Corrects a conservative set of high-confidence Portuguese typos and capitalizes paragraphs. */
export function autoCorrectPtBr(text) {
  const corrected = String(text ?? '').replace(/[\p{L}\p{M}]+/gu, (word) => {
    const replacement = COMMON_PT_BR_CORRECTIONS[normalizeWord(word)];
    return replacement ? preserveCapitalization(word, replacement) : word;
  });
  return corrected.replace(/(^|\n)([ \t]*)(\p{Ll})/gu, (_match, lineStart, spaces, firstLetter) => (
    `${lineStart}${spaces}${firstLetter.toLocaleUpperCase('pt-BR')}`
  ));
}

/** Returns only high-confidence, context-sensitive punctuation suggestions for user review. */
export function getPtBrGrammarSuggestion(text) {
  const value = String(text ?? '');
  const greeting = value.match(/^(\s*)(olá|oi|bom dia|boa tarde|boa noite)(\s+)([^\s,!?.]+)/i);
  if (greeting) {
    const [, leading, salutation, spaces, addressee] = greeting;
    const salutationText = preserveCapitalization(salutation, salutation.toLocaleLowerCase('pt-BR'));
    const suggestion = `${leading}${salutationText}, ${addressee}${value.slice(greeting[0].length)}`;
    return { reason: 'Vírgula após o cumprimento', text: suggestion };
  }

  const introductoryConnector = value.match(/^(\s*)(no entanto|além disso|por isso|por outro lado|por favor|por gentileza|por exemplo)(\s+)(?!,)/i);
  if (introductoryConnector) {
    const [, leading, connector] = introductoryConnector;
    const connectorText = preserveCapitalization(connector, connector.toLocaleLowerCase('pt-BR'));
    return {
      reason: 'Vírgula após a expressão inicial',
      text: `${leading}${connectorText}, ${value.slice(introductoryConnector[0].length)}`,
    };
  }

  const finalPlease = value.match(/^(.*\S)(\s+)(por favor)([.!?]?)$/i);
  if (finalPlease && !/[,;:]$/.test(finalPlease[1])) {
    return {
      reason: 'Vírgula antes de “por favor”',
      text: `${finalPlease[1]}, ${finalPlease[3]}${finalPlease[4]}`,
    };
  }
  return null;
}

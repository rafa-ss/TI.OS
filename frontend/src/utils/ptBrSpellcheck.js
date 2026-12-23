const COMMON_PT_BR_WORDS = `
  a ao aos as até com como da das de do dos e ela elas ele eles em entre era essa essas esse esses esta este estes foi foram há isso isto já mais mas me meu minha não nas nem no nos nossa nossas nosso nossas o os ou para pela pelas pelo pelos por porque qual quando que quem se sem ser seu sua suas também te tem tenho ter todos todo tu um uma umas uns vai você vocês
  olá oi bom dia boa tarde boa noite equipe equipes escola escolas secretaria secretária atendimento chamados problema resolvido resolvida dúvida resposta mensagens informar informação sistema módulo usuário alunos funcionário quadro funcional frequência calendário horário histórico nota conceito relatório conteúdo ocorrência técnico técnicos técnica servidor computador internet aplicativo acesso senha arquivo arquivos anexo imagem documento enviar enviado enviada enviaríamos enviado equipe responsável aberto aberta encerrado encerrada encerrar encerramento resolver verificar verificação análise atualizado atualização manutenção configuração instalar funcionando funcionamento ajuda preciso precisa precisamos poderá poderão consegue favor obrigado obrigada aguardar aguardando retorno contato telefone formulário cadastro matrícula acadêmico diário classe turma página botão clicar selecione selecionar opção função situação atenção próximo próxima possível impossível automático automática rápido rápida última último urgência experiência nível validação organização conexão endereço código correção operação educação assunto descrição dados anexar anexado anexo resposta informada informado acesso redefinir conta nome número escolar solucionar solução finalidade dificuldade apresenta apresentar apresentou demais depois atualmente anteriormente infelizmente seguinte necessário necessária realizado realizada suporte verificado corrigido corrigida corrigir estava estão esteve será serão gostaria poderia deve devem deverá ainda aqui aí contudo portanto entretanto além disso por isso por outro lado prezado prezada tempo verdade conversa internet wi-fi
`;
const WORDS_BY_NORMALIZED = new Map(COMMON_PT_BR_WORDS.trim().split(/\s+/u).map((word) => [normalizeWord(word), word]));
const KNOWN_WORDS = new Set(WORDS_BY_NORMALIZED.keys());
const KNOWN_TECHNICAL_WORDS = new Set(['gestorweb', 'ctec', 'inep', 'whatsapp', 'pdf', 'png', 'jpg', 'webp', 'wifi']);

function normalizeWord(word) {
  return String(word).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
}

function damerauDistance(left, right) {
  const matrix = Array.from({ length: left.length + 1 }, () => Array(right.length + 1).fill(0));
  for (let i = 0; i <= left.length; i += 1) matrix[i][0] = i;
  for (let j = 0; j <= right.length; j += 1) matrix[0][j] = j;
  for (let i = 1; i <= left.length; i += 1) {
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) {
        matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + 1);
      }
    }
  }
  return matrix[left.length][right.length];
}

/** Local typo hints only; suggestions stay on the device and require confirmation. */
export async function getPtBrSpellingSuggestion(text) {
  const value = String(text ?? '');
  const words = [...value.matchAll(/[\p{L}]{4,}/gu)];
  for (const match of words) {
    const word = match[0];
    const normalized = normalizeWord(word);
    if (KNOWN_TECHNICAL_WORDS.has(normalized) || KNOWN_WORDS.has(normalized) || word === word.toLocaleUpperCase('pt-BR')) continue;
    const maxDistance = normalized.length <= 5 ? 1 : 2;
    let bestDistance = maxDistance + 1;
    let candidates = [];
    for (const candidate of KNOWN_WORDS) {
      if (Math.abs(candidate.length - normalized.length) > maxDistance) continue;
      const distance = damerauDistance(normalized, candidate);
      if (distance < bestDistance) {
        bestDistance = distance;
        candidates = [candidate];
      } else if (distance === bestDistance) candidates.push(candidate);
    }
    if (bestDistance > maxDistance || candidates.length !== 1) continue;
    const candidate = WORDS_BY_NORMALIZED.get(candidates[0]);
    const start = match.index;
    const end = start + word.length;
    const correctedWord = word[0] === word[0].toLocaleUpperCase('pt-BR')
      ? candidate[0].toLocaleUpperCase('pt-BR') + candidate.slice(1)
      : candidate;
    return {
      reason: `Possível erro: “${word}” → “${correctedWord}”`,
      text: `${value.slice(0, start)}${correctedWord}${value.slice(end)}`,
    };
  }
  return null;
}

# Portal de atendimento GestorWeb — implantação e operação

O módulo foi adicionado ao frontend/backend existente, com experiência escolar separada e APIs com autenticação própria. Em desenvolvimento, abra `/portal-escolas`. Em produção, um hostname começando por `suporte.` ou `portal-escolas.` mostra somente o portal escolar; por exemplo, `https://suporte.seudominio.gov.br`.

## Configuração obrigatória do primeiro acesso

A senha inicial atualmente configurada como padrão é `Ctec@2026`, compartilhada entre as escolas e usada somente para solicitar o cadastro. O responsável ainda não ganha acesso ao portal: a equipe precisa validar o cadastro e enviar o código temporário. Depois da validação, o responsável cria sua senha pessoal. A senha padrão pode ser substituída configurando `SCHOOL_PORTAL_INITIAL_PASSWORD` no ambiente do backend. Reinicie o backend depois de alterar a variável. Essa senha não deve ser usada como senha pessoal de uma conta.

## Fluxo de ativação

1. O responsável envia INEP, senha inicial, nome completo, WhatsApp e função opcional.
2. A conta fica pendente; não consegue entrar nem ver chamados.
3. Um atendente confere a identidade/representação da escola fora do portal.
4. Em **Atendimento GestorWeb → Cadastros pendentes**, use “Conferi e gerar código”. A tela oferece **“Abrir WhatsApp e enviar”** com o número e a mensagem preenchidos; confira o destinatário e toque em Enviar no WhatsApp. O sistema não usa API e não consegue confirmar entrega. Há também uma opção para copiar a mensagem como alternativa. O código é de uso único e expira em 30 minutos.
5. O responsável informa INEP e código, cria uma senha pessoal (mínimo 10 caracteres) e então entra com INEP + senha.
6. Para troca de responsável, o atendente usa “Redefinir acesso”. Isso encerra a sessão atual e emite um novo código de ativação.

A senha inicial comum é apenas uma porta para solicitar cadastro. A conta somente é liberada após aprovação e verificação por código. A equipe deve confirmar o número por uma fonte institucional conhecida antes de enviar o código. Na aba de cadastros, somente administradores podem bloquear/desbloquear acessos ou excluir o cadastro de acesso. A exclusão do cadastro preserva os chamados e históricos da escola; o bloqueio encerra as sessões ativas e o desbloqueio exige novo login.

## Numeração dos chamados

Chamados novos recebem um código sequencial no formato `0001/AAAA`, controlado atomicamente pelo backend por ano e no fuso `America/Sao_Paulo`. Os códigos históricos não são alterados. Quando todos os registros de chamados forem apagados (por exemplo, na limpeza dos dados de teste), o contador próprio do módulo é zerado automaticamente antes da próxima abertura, que inicia novamente em `0001/AAAA`.

## Horário

O portal aceita chamados e respostas a qualquer hora. O backend informa horário de atendimento de segunda a sexta-feira, 08h–12h e 14h–18h, fuso `America/Sao_Paulo`; fora desse período, a interface avisa que a resposta da equipe ocorrerá no próximo expediente. Feriados/recessos ainda não são configurados pelo calendário.

## Fila técnica e relatórios

A tela interna apresenta um quadro com três colunas: **Em aberto**, **Em andamento** e **Resolvido**. Os chamados em aberto são ordenados pelo horário de entrada na fila (`queueEnteredAt`); o mais antigo recebe o destaque “Próximo atendimento”. Técnicos, atendentes e administradores podem assumir um chamado aberto; a reivindicação é atômica para evitar dois responsáveis. Depois de assumido, o chamado e seus anexos ficam visíveis somente ao responsável e aos administradores, inclusive após resolvido; os demais perfis internos recebem apenas o evento necessário para remover o cartão da fila. A escola continua vendo seus próprios chamados. Quando a escola responde a um chamado aguardando retorno, ele volta ao final da fila e fica sem responsável até ser assumido novamente. A situação “Aguardando resposta da escola” fica como subtipo/etiqueta dentro da coluna Em andamento. Não há prioridade de urgência no formulário.

A conversa abre em uma página própria (`/atendimento-gestorweb/chamados/:id`) ao selecionar um cartão, com histórico amplo, resumo lateral e resposta fixa no rodapé; o botão “Voltar à fila” retorna ao quadro. O detalhe individual também é autorizado pela API segundo o responsável atribuído. Técnicos e atendentes podem mover para **Excluídos** os chamados que têm permissão para ver; isso os retira do quadro e do portal da escola, mas preserva o registro e anexos. A lixeira é administrativa: somente administradores podem restaurar ou apagar permanentemente; a exclusão permanente remove também arquivos locais privados do chamado. Eventos Server-Sent Events (SSE), autenticados com o token interno, atualizam a fila de técnicos quando uma escola abre ou responde um chamado, ou quando a equipe muda a situação. O broadcaster SSE é em memória; para múltiplas instâncias simultâneas de backend, deverá ser conectado a um pub/sub compartilhado (por exemplo Redis) ou complementado com polling.

A aba **Relatórios** oferece filtro por período, totais por situação, média de tempo de resolução e até 20 escolas com maior volume; permite exportar CSV. O botão de copiar link permanece disponível para divulgar o portal escolar.

## Confirmação de encerramento

Um chamado ativo já impede a abertura de outro; o portal informa qual chamado precisa ser concluído. O botão **Encerrar chamado** só aparece depois que o técnico seleciona **Mensagem final** e envia explicitamente a resposta. Se a escola responder em vez de encerrar, o pedido de confirmação some e o atendimento continua, mas a abertura de novos chamados permanece bloqueada até o chamado ser encerrado pela escola ou pela equipe. Uma nova mensagem final reapresenta o botão. O bloqueio também é aplicado no backend, não apenas na interface. O endpoint escolar autenticado é `POST /api/v1/school-support/portal/tickets/:id/close` e só aceita o encerramento quando a equipe solicitou confirmação.

## Segurança e dados

- O token escolar tem claim e audiência próprios; o middleware interno rejeita tokens do portal escolar.
- Cada consulta escolar é filtrada pelo ID da escola associada à conta.
- Anexos do canal são guardados em `school-support-private` (fora da pasta estática `/uploads`) e só são entregues por rota autenticada e autorizada.
- Ao completar 30 dias em situação **Resolvido**, os anexos são apagados automaticamente; o chamado e as mensagens permanecem, com indicação de que o arquivo expirou. Se o chamado for reaberto antes do prazo, a contagem é cancelada e reinicia no próximo encerramento.
- A limpeza roda na inicialização do backend e depois a cada seis horas; exclusões interrompidas ficam pendentes para nova tentativa.
- O volume/pasta privada deve ser persistente e protegido por backup no servidor de produção. Em hospedagem efêmera, configure um volume persistente antes de habilitar anexos.
- O portal coleta nome, WhatsApp e função opcional; data de nascimento não foi incluída por não haver necessidade definida.
- A API possui limites de tentativas nas rotas públicas de cadastro, login e ativação.

## Endpoints principais

Públicos: `/api/v1/school-support/hours`, `/branding`, `/enroll`, `/activate`, `/login`.
Conta escolar autenticada: `/portal/me`, `/portal/tickets` e subrotas de mensagens/anexos.
Equipe autenticada: `/staff/events` (SSE), `/staff/enrollments`, `/staff/tickets`, `/staff/reports` e subrotas para aprovação, resposta, situação e anexos. Exclusão lógica: `/staff/tickets/:id/archive`; lixeira somente de admin: `/staff/archived-tickets`, `/restore` e `/permanent`. Também só admin pode usar `/staff/enrollments/:id/block`, `/unblock` e `DELETE /staff/enrollments/:id` para administrar cadastros escolares.

## Domínio separado

Configure DNS para o subdomínio de suporte apontando para a mesma hospedagem do frontend (CNAME/A conforme o provedor) e habilite TLS/HTTPS. O SPA reconhece hosts `suporte.*` e `portal-escolas.*` e abre exclusivamente o portal. O backend continua no endpoint de API configurado em `VITE_API_URL`; não use `localhost` no build de produção. A restrição de acesso é aplicada também no backend e não depende apenas do endereço separado.

Na área interna **Atendimento GestorWeb**, os botões “Abrir portal escolar” e “Copiar link para escolas” permitem divulgar o endereço. Se o portal estiver em subdomínio separado, defina `VITE_SCHOOL_PORTAL_URL=https://suporte.seudominio.gov.br` nas variáveis de build do frontend. Sem essa variável, o endereço copiado será o domínio atual com `/portal-escolas`.

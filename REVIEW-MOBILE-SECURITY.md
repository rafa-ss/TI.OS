# Revisão técnica, segurança e responsividade — TI.OS

**Data:** 21/12/2026  
**Resultado:** build frontend aprovado; sintaxe backend aprovada; verificações de layout móvel aprovadas nas rotas e modais amostrados. A validação não substitui testes integrados em ambiente com banco e serviços reais.

## Ajustes aplicados

- Tela de login restaurada à composição original: cartão central, fundo azul-marinho com circuito, ícones tecnológicos flutuantes, informações CTEC e os mesmos controles de autenticação. O botão “Entrar” usa azul fixo (`blue-700`), como solicitado.
- Não há mais logotipo CTEC embutido nesta alteração. Login, menu lateral, portal escolar e favicon usam o logotipo global salvo em Configurações; URLs de upload local são resolvidas pelo host da API. A tela de configurações continua permitindo que somente administradores atualizem essa imagem global. Referências antigas ao caminho temporário `/ctec-logo.png` são limpas pelas configurações da API.
- Abas de atendimento GestorWeb (“Fila de chamados”, “Cadastros pendentes” e “Excluídos”) agora usam os estilos de botão do tema: a aba ativa acompanha a cor principal e o estilo configurado; as inativas usam a superfície e cores do tema, sem azul fixo.
- Formulário de cadastro/edição de escolas: campos passam a empilhar em telas estreitas e só usam colunas em telas maiores.
- Formulário de lote de estoque: mesma adaptação de coluna única no celular.
- CORS: mantém allowlist exata, inclui o domínio online reportado (`https://ti-os-lql6.vercel.app`) e origens locais por padrão; domínios próprios podem ser adicionados em `CORS_ORIGIN`. Origem não listada continua sem autorização.
- Segurança de inicialização: produção exige que `JWT_SECRET` esteja definido; segredo com menos de 32 caracteres gera alerta, sem derrubar uma implantação que já usa esse segredo. O CORS usa o domínio Vercel atual na allowlist padrão, sem exigir `CORS_ORIGIN`.
- Removidos valores padrão compartilhados para `SCHOOL_PORTAL_INITIAL_PASSWORD` e `SEED_ADMIN_PASSWORD`. A criação do administrador inicial exige senha configurada com pelo menos 12 caracteres; a senha não é mais escrita no log.
- Vite permite o hostname de preview `.e2b.app`, mantendo a lista de hosts restrita ao domínio do preview.
- Dependências/lockfiles foram atualizados com correções não-major possíveis; não foi usado `npm audit fix --force`.

## Verificações executadas

- `frontend`: `npm run build` — **aprovado**.
- `backend`: `node --check` em todos os arquivos JavaScript de `src` — **aprovado**.
- Chromium/Playwright em viewports de **320×740, 375×812, 390×844 e 768×1024** para login, escolas, equipamentos, chat e painel: largura de documento/viewport coincidente, sem overflow horizontal detectado e sem erro de runtime nos mocks usados.
- Após restaurar o login, retestei em **390×844 e 1280×900**: gradiente escuro original e sem overflow ou erro de runtime. Com uma URL de logo simulando a imagem salva em Configurações, login, sidebar, portal escolar e favicon usaram exatamente o mesmo endereço e carregaram a imagem nas duas larguras.
- Modais de cadastro de escola e lote de estoque em **320, 375 e 390 px**: não provocaram overflow horizontal.
- Smoke test CORS (preflight `OPTIONS`): a origem `https://ti-os-lql6.vercel.app` recebeu `Access-Control-Allow-Origin` mesmo com `CORS_ORIGIN` contendo somente localhost; uma origem aleatória não recebeu o cabeçalho. Configuração `production` sem `CORS_ORIGIN` também iniciou com a allowlist padrão.
- Configuração de produção: sem `CORS_ORIGIN`, a origem Vercel continua permitida; ausência de `JWT_SECRET` impede inicialização; um segredo curto existente é aceito com alerta e 32 caracteres são aceitos sem alerta.
- As respostas de API dos testes visuais foram simuladas. Não foi feito login real nem teste integrado com MongoDB, Supabase ou dados de produção.

## Riscos de dependências ainda pendentes

Auditoria completa após atualização segura dos locks:

| Projeto | Total | Críticas | Altas | Moderadas |
|---|---:|---:|---:|---:|
| Frontend | 4 | 1 | 1 | 2 |
| Backend | 12 | 2 | 4 | 6 |

- **Backend — `mongoose`/driver MongoDB (críticas):** correção recomendada pela auditoria requer Mongoose 9, salto major. Agendar atualização e testes de compatibilidade com o banco antes de implantar.
- **Backend — `xlsx` (alta):** riscos de prototype pollution e ReDoS; a auditoria não oferece correção para a versão instalada. Planejar substituição ou atualização por distribuição mantida e testar importações de XLS/XLSX/CSV.
- **Backend — `exceljs`/`unzipper` (alta):** cadeia contém aviso Zip Slip; a sugestão automática do npm aponta uma versão major inconsistente/mais antiga e não foi aplicada. Revisar atualização/substituição antes de processar arquivos não confiáveis.
- **Backend — `zod` e `csv-parse`:** correções sugeridas exigem saltos major; compatibilidade dos validadores/importadores deve ser testada.
- **Frontend — `react-router-dom` (alta/moderada):** correção recomendada é a versão 7, major. Testar navegação, guards e redirects antes da adoção.
- **Frontend — `vite`/`esbuild` (inclui crítica no relatório completo):** correção recomendada é Vite 8, major; envolve toolchain de build e plugin. Não expor servidor de desenvolvimento publicamente até atualizar.

## Configuração necessária antes de implantação

Modelos sem segredos reais estão em `backend/.env.example` e `frontend/.env.example`. Copie-os para `.env` no ambiente adequado e configure os valores antes de iniciar.

Configure no ambiente de produção:

- `JWT_SECRET`: segredo aleatório forte com pelo menos 32 caracteres.
- `CORS_ORIGIN`: opcional para a origem `https://ti-os-lql6.vercel.app`, já permitida por padrão. Para outros domínios, informe uma lista separada por vírgulas de origens exatas; não usar `*`.
- `SEED_ADMIN_PASSWORD`: senha forte com pelo menos 12 caracteres caso o sistema precise criar o administrador inicial.
- `SCHOOL_PORTAL_INITIAL_PASSWORD`: defina explicitamente se o fluxo de solicitação inicial de acesso escolar deve ficar habilitado. Sem ela, a solicitação inicial fica desabilitada, intencionalmente.

## Limites desta revisão

Não há suíte automatizada de testes configurada; o comando `lint` apenas imprime “No linter configured”. A limpeza de URLs temporárias do logotipo foi verificada estaticamente, mas ainda deve ser confirmada na primeira leitura com MongoDB real. A propagação foi testada com URL e respostas simuladas, não com upload real. Não foi possível validar autenticação real, upload em storage externo, operações de produção ou todos os fluxos de negócio. A checagem móvel foi feita em navegador Chromium com viewports simulados, não em aparelhos físicos. Os resultados visuais não confirmam a correção de integrações externas.

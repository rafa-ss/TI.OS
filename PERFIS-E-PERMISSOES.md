# Perfis e permissões

## Hierarquia

1. Atendente
2. Técnico
3. Administrador
4. Super Admin

A única conta Super Admin é `rafasantos.tec@gmail.com`. Na inicialização do backend, a API promove essa conta existente automaticamente para `superadmin` (sem alterar a senha). O e-mail e o perfil dessa conta são protegidos; a conta não pode ser criada novamente, desativada ou removida pelo gerenciamento de usuários. A API também rebaixa qualquer outro usuário que esteja indevidamente gravado como `superadmin`.

## Configuração

Acesse **Usuários e perfis → Permissões por perfil** com a conta Super Admin. A matriz controla acesso, criação, alteração, exclusão e ações específicas por módulo. As escolhas são persistidas na coleção `rolepermissions` do MongoDB e verificadas no backend; esconder páginas ou botões não é a única barreira. O Super Admin sempre mantém acesso total. Os dados existentes com `admin`, `tecnico` e `atendente` continuam compatíveis.

## Aparência global e preferências pessoais

Somente o Super Admin pode salvar configurações globais: marca, tema padrão, cores, fontes, componentes, imagens e navegação. Essas mudanças são compartilhadas por todo o sistema. Todos os demais perfis, inclusive Administrador, veem apenas **Cores** e **Fontes**. As escolhas pessoais ficam salvas no navegador por conta e não alteram as configurações globais nem as preferências de outros usuários. A API também bloqueia tentativas de alteração global por não Super Admin.

## Notas de implantação

- O documento global de permissões é criado quando a matriz é salva pela primeira vez; até lá, valem os padrões incluídos no código.
- Para executar a promoção diretamente no ambiente que tem acesso ao MongoDB, rode `cd backend && npm run promote-superadmin`. O comando mostra o nome do banco conectado, procura o e-mail ignorando maiúsculas e espaços ao redor, promove somente a conta correspondente, rebaixa eventuais outros registros `superadmin` a `admin` e não muda a senha nem ativa contas. Se não encontrar a conta, confira se `MONGODB_URI` aponta para o banco correto.
- Se a conta `rafasantos.tec@gmail.com` não estiver cadastrada ou estiver inativa, crie/ative a conta existente antes do primeiro login. A implantação não cria uma nova conta nem altera senhas.
- Alterações na matriz passam a valer imediatamente no servidor (o cache de leitura é invalidado ao salvar).

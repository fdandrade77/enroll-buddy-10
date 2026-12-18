# Roadmap

## Dependências apontadas pela hospedagem

- [x] Atualizar as versões vulneráveis de Vite e cross-spawn e eliminar o tinypool vulnerável
- [x] Validar testes, compilação e acesso à entrada e matrícula pública — 30 testes passaram
- [x] Conferir os arquivos de dependências usados na hospedagem — sem alertas para os três pacotes no relatório npm; outros pacotes permanecem fora deste pedido

- [x] Restaurar a notificação de nova matrícula pelo Resend
- [x] Implantar e validar a função de envio
- [x] Validar os registros DNS do Resend no Registro.br
- [x] Confirmar destinatário, acionamento automático e aceitação do e-mail de teste

## Verificação de acesso e segurança

- [x] Conferir as políticas de cursos e materiais após as correções de segurança
- [x] Testar entrada e matrícula pública na prévia e no endereço publicado Lovable
- [x] Identificar falha de conexão segura no domínio próprio e ausência de vínculo com este projeto
- [ ] Restabelecer o domínio próprio — depende da confirmação do usuário e de plano compatível na conexão de domínio
- [x] Concluir análise aprofundada de segurança — encontrados alertas adicionais, separados do problema de acesso pelo domínio
- [ ] Validar painel com conta administrativa autorizada — a conta disponível para o teste não tem acesso ao painel

## Alertas de segurança selecionados

- [x] Proteger as três exportações contra fórmulas maliciosas
- [x] Autenticar notificações automáticas e usar somente dados da matrícula salva
- [x] Impedir matrícula pública marcada como paga e consultas de papéis de terceiros
- [x] Desativar a criação pública do primeiro administrador
- [x] Remover detalhes internos dos erros de cadastro de vendedor
- [x] Proteger os materiais e manter acesso autorizado com links temporários
- [x] Testar as correções e atualizar somente os doze alertas selecionados

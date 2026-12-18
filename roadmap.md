# Roadmap

## Publicação na Hostinger

- [x] Impedir a geração de arquivos sem configuração válida de conexão
- [x] Gerar e testar o pacote de produção com a configuração atual e as rotas de entrada e matrícula — 59 testes passaram; a versão compilada abriu entrada, matrícula e atualização de página sem erros
- [x] Preparar o ZIP pronto para envio à Hostinger, com index.html, assets e .htaccess e sem credenciais privadas
- [ ] Substituir os arquivos publicados na Hostinger — depende do acesso do usuário à hospedagem; pacote corrigido entregue

## Comissão fixa por venda

- [x] Contar comissão fixa em toda venda, independentemente do pagamento, mantendo percentual por pagamento e tráfego mensal
- [x] Validar testes, compilação e fechamento no painel com dados simulados — 52 testes passaram; duas vendas não pagas geraram R$ 300,00, sem alteração ao alternar o pagamento

## Correção do tráfego no fechamento

- [x] Restaurar somente o campo de tráfego mensal e seu desconto no líquido, mantendo despesas e parcelas de comissão fora do painel
- [x] Validar o cálculo, a compilação e o funcionamento no painel — 50 testes passaram; tráfego de R$ 10,00 sobre comissão de R$ 28,80 resultou em R$ 18,80 líquidos

## Fechamento simplificado por matrícula paga

- [x] Mover o fechamento para logo abaixo dos filtros e reduzir o menu lateral administrativo
- [x] Calcular uma comissão imediata por matrícula paga e zero para matrícula não paga
- [x] Remover os controles de parcelas de comissão e despesas do fechamento
- [x] Alinhar a visão do vendedor e a exportação à nova regra, preservando os registros históricos
- [x] Validar testes, compilação e comportamento no painel — 49 testes e simulação do botão, layout e CSV passaram

## Três alertas de preço e acesso selecionados

- [x] Derivar o preço de novas matrículas públicas do curso, preservando descontos administrativos e registros existentes
- [x] Exigir vendedor ativo para consultar alunos, comissões e materiais
- [x] Trocar links assinados por leitura autenticada dos materiais
- [x] Executar testes e conferir as políticas aplicadas — 44 testes passaram; verificações básicas sem alertas
- [x] Atualizar somente os três alertas selecionados

## Demais vulnerabilidades de dependências

- [x] Corrigir react-router-dom (7.18.5), as dependências vulneráveis de comunicação e gráficos e zod (4.6.6)
- [x] Conferir todas as versões resolvidas — nenhuma vulnerabilidade conhecida nas 50 dependências de produção
- [x] Validar compilação, 30 testes e navegação pública após as atualizações
- [ ] Resolver alertas moderados indiretos de drizzle-kit e @tailwindcss/typography — aguardam versões estáveis compatíveis que deixem de incluir esbuild 0.18 e postcss-selector-parser 6.0.10; não forçar versões, adotar pré-lançamento ou rebaixar a ferramenta de estilos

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

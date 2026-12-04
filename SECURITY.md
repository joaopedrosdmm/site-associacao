# Comunicar uma vulnerabilidade

Comunica falhas por um canal privado com o mantenedor. Se o GitHub mostrar **Security → Report a vulnerability**, usa esse formulário; a disponibilidade depende de a comunicação privada estar ativada. Se não estiver disponível, pede um canal privado sem publicar pormenores exploráveis. Não há endereço de segurança ou prazo de resposta garantido nesta fase.

Inclui a revisão afetada, passos de reprodução com dados fictícios, impacto e configuração relevante. Não envies segredos TOTP, códigos por e-mail, tokens, chaves, documentos de identificação ou dumps da base. Não testes instalações de terceiros sem autorização.

## Ao operar uma instalação

- Guarda `.env`, uploads e a base de dados fora do conteúdo público. Nunca publiques dados administrativos numa issue ou num repositório.
- Usa HTTPS, segredos próprios e os dois fatores administrativos. A ferramenta `admin` roda o segundo fator quando é repetida.
- Mantém e-mail local apenas em desenvolvimento. Códigos locais ficam na base privada; em produção o corpo OTP não é persistido.
- Revê acessos, backups e dependências. Testes passados não equivalem a uma auditoria de segurança completa.

Consulta [operação](docs/operations.md) e [personalização](docs/personalizacao.md) antes de uma instalação com dados reais. Esta versão não anuncia suporte de longo prazo nem certificação de segurança.

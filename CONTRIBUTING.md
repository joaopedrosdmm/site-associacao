# Contribuir

Contribuições que ajudem associações e coletivos a instalar, adaptar e manter o site são bem-vindas. Começa pelo [guia de instalação](docs/instalacao.md).

Antes de uma alteração grande, descreve o problema e o resultado pretendido numa issue. Para uma correção pequena, abre um pull request com o comportamento anterior, o novo e as verificações feitas. Usa português na documentação e nos textos para os utilizadores.

## Preparar uma alteração

Cria uma branch, mantém a alteração focada e usa as versões do lockfile. Usa apenas dados fictícios. Nunca incluas `.env`, bases locais, dumps, códigos de acesso, dados pessoais ou capturas com dados pessoais. Materiais externos precisam de origem e licença explícitas.

O [percurso de verificação](docs/instalacao.md#verificar-alterações) explica a base de teste separada e os comandos de tipos, lint, testes e build.

Não alteres migrações já aplicadas: acrescenta uma nova quando o esquema mudar. Cada migração deve poder ser repetida sem efeito. Mantém autorização e validação no servidor, uploads privados fora de `static` e rascunhos fora do conteúdo público.

## Licença

Ao propor código, confirmas que o podes disponibilizar sob a licença [MIT](LICENSE). Para falhas de segurança, segue [SECURITY.md](SECURITY.md) e não abras uma issue pública com detalhes exploráveis.

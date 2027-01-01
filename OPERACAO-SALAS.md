# Como o Mosaico Sala apaga uma sessão

Ao abrir **Aplicar em sala** ou **Planejamento**, o professor aciona a verificação das próprias salas. A sala precisa ter passado **mais de uma hora** sem alteração ou sinal de presença. Quem conduz ou participa envia um sinal periódico enquanto continua na sala. O horário da nuvem e os registros recentes em membros, pacotes e envios protegem a aula em andamento. A verificação acontece antes de recuperar a sessão guardada no navegador.

Ao confirmar **Encerrar sala**, a limpeza começa imediatamente. Baixe o relatório antes de encerrar. Se uma exclusão parar no meio, a próxima verificação tenta concluí-la. A limpeza remove envios, pacotes, participantes e a presença antes de apagar o documento da sala. As atividades da biblioteca e do planejamento são independentes.

A verificação no acesso funciona sem serviço agendado e sem ativar TTL. O campo preexistente `expiresAt` conserva o prazo administrativo original de 24 horas. A regra de uma hora usa o momento da última atividade.

## Configuração

O arquivo `firebase.json` usa `firestore-producao.rules`, que contém as regras de produção com os ajustes de sala. A hospedagem ignora esse arquivo. O arquivo `firestore.rules` é a versão de desenvolvimento. Ele inclui recursos de autoria ainda ausentes da configuração ativa e continua disponível aos testes. Qualquer ampliação dos acessos de autoria deve ser revisada separadamente.

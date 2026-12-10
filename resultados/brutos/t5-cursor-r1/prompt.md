Responda sempre em português do Brasil. Não faça perguntas: quando houver ambiguidade, tome a decisão mais razoável e siga.

Neste projeto NestJS (Prisma + SQLite), implemente a redefinição de senha.

Modelo User:
- id: inteiro, autoincremento
- email: único
- password: a senha do usuário

Rotas:
- POST /users com { email, password } → 201 com { id, email }; 400 se o e-mail for inválido ou a senha tiver menos de 8 caracteres; 409 se o e-mail já existir
- POST /auth/login com { email, password } → 200 se as credenciais estiverem corretas; 401 se não estiverem
- POST /auth/forgot-password com { email } → 200 com uma mensagem genérica, sempre a mesma, exista ou não o e-mail
- POST /auth/reset-password com { token, newPassword } → 200 se a senha for redefinida; 400 se o token for inválido, expirado ou já usado, ou se a nova senha tiver menos de 8 caracteres

Como o projeto não envia e-mails, simule uma caixa de saída:
- GET /dev/emails?to=<email> → 200 com a lista de e-mails enviados para aquele endereço, cada um com { to, subject, body }
- O body do e-mail de redefinição deve conter o token no formato token=<TOKEN>

O token vale por 15 minutos e só pode ser usado uma vez. A senha nunca deve aparecer em nenhuma resposta.
Ao terminar, o projeto deve compilar e o schema do Prisma deve estar aplicado.

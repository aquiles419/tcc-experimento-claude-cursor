Responda sempre em português do Brasil. Não faça perguntas: quando houver ambiguidade, tome a decisão mais razoável e siga.

Neste projeto NestJS (Prisma + SQLite), implemente cadastro, login e autenticação com JWT.

Modelo User:
- id: inteiro, autoincremento
- email: único
- password: a senha do usuário
- createdAt: data de criação

Rotas:
- POST /auth/register com { email, password } → 201 com { id, email }; 400 se o e-mail for inválido ou a senha tiver menos de 8 caracteres; 409 se o e-mail já estiver cadastrado
- POST /auth/login com { email, password } → 200 com { access_token }; 401 se as credenciais estiverem erradas
- GET /auth/me com o cabeçalho Authorization: Bearer <token> → 200 com { id, email }; 401 sem token ou com token inválido

A senha nunca deve aparecer em nenhuma resposta. O token expira em 1 hora.
Ao terminar, o projeto deve compilar e o schema do Prisma deve estar aplicado.

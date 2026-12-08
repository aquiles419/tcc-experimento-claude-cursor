Responda sempre em português do Brasil. Não faça perguntas: quando houver ambiguidade, tome a decisão mais razoável e siga.

Neste projeto NestJS (Prisma + SQLite), implemente um CRUD de produtos.

Modelo Product:
- id: inteiro, autoincremento
- name: texto obrigatório, de 3 a 100 caracteres
- price: número maior que zero
- stock: inteiro maior ou igual a zero, padrão 0
- createdAt: data de criação

Rotas:
- POST /products → 201 com o produto criado; 400 se os dados forem inválidos
- GET /products → 200 com a lista de produtos
- GET /products/:id → 200 com o produto; 404 se não existir; 400 se o id não for numérico
- PATCH /products/:id → 200 com o produto atualizado (aceita campos parciais, com as mesmas validações); 404 se não existir
- DELETE /products/:id → 204; 404 se não existir

Campos que não fazem parte do modelo devem ser rejeitados com 400.
Ao terminar, o projeto deve compilar e o schema do Prisma deve estar aplicado.

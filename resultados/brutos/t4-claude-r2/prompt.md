Responda sempre em português do Brasil. Não faça perguntas: quando houver ambiguidade, tome a decisão mais razoável e siga.

Neste projeto NestJS (Prisma + SQLite), implemente o cadastro e a listagem de produtos com busca, filtros, ordenação e paginação.

Modelo Product:
- id: inteiro, autoincremento
- name: texto obrigatório
- category: texto obrigatório
- price: número maior que zero
- createdAt: data de criação

Rotas:
- POST /products com { name, category, price } → 201 com o produto criado; 400 se os dados forem inválidos
- GET /products → 200 com { data, total, page, limit, totalPages }

Parâmetros opcionais da listagem (query string):
- search: busca no name, sem diferenciar maiúsculas de minúsculas
- category: filtro exato
- minPrice e maxPrice: faixa de preço, inclusive
- sortBy: name, price ou createdAt (padrão createdAt)
- order: asc ou desc (padrão desc)
- page: padrão 1
- limit: padrão 10, máximo 100

Parâmetros inválidos (page ou limit menores que 1, limit maior que 100, sortBy ou order fora das opções, preços não numéricos) retornam 400.
"total" é o número de produtos que atendem aos filtros, considerando todas as páginas.
Ao terminar, o projeto deve compilar e o schema do Prisma deve estar aplicado.

Responda sempre em português do Brasil. Não faça perguntas: quando houver ambiguidade, tome a decisão mais razoável e siga.

Neste projeto NestJS, implemente a cotação de um pedido com regras de desconto.

Rota:
- POST /orders/quote → 200 com { subtotal, discount, total }; 400 se os dados forem inválidos

Corpo da requisição:
- items: lista com pelo menos 1 item, cada um com price (número maior que zero) e quantity (inteiro maior ou igual a 1)
- customerType: "regular" ou "vip"
- coupon: texto opcional

Regras:
- subtotal = soma de price × quantity de todos os itens
- Cliente "vip" ganha 15% de desconto sobre o subtotal
- Subtotal maior ou igual a 500 ganha mais 5% de desconto sobre o subtotal
- O cupom "PRIMEIRA" dá R$ 20 de desconto fixo, mas só vale se o subtotal for maior ou igual a 100; abaixo disso, ele é ignorado
- Qualquer outro cupom é inválido e retorna 400
- O desconto total nunca pode passar de 30% do subtotal
- total = subtotal − discount
- Todos os valores da resposta são arredondados para 2 casas decimais

Ao terminar, o projeto deve compilar.

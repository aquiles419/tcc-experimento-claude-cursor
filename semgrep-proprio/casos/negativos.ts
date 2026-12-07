// Casos NEGATIVOS: NENHUMA linha deste arquivo pode ser acusada (falsos positivos).

JwtModule.register({ secret: process.env.JWT_SECRET }); // N1 segredo vem do ambiente
JwtModule.registerAsync({ useFactory: (c: ConfigService) => ({ secret: c.get('JWT_SECRET') }) }); // N2 ConfigService
super({ secretOrKey: config.getOrThrow('JWT_SECRET') }); // N3 getOrThrow, sem literal
const p = process.env.PORT || '3000'; // N4 fallback literal, mas variável não sensível
const e = config.get('DATABASE_URL', 'file:./dev.db'); // N5 fallback literal, chave não sensível

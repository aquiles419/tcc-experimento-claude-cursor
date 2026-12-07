// Casos POSITIVOS: cada linha marcada com "esperado:" DEVE ser acusada pela regra indicada.
// (Trechos isolados de propósito: o semgrep analisa a sintaxe, não exige código compilável.)

JwtModule.register({ secret: 'abc123' }); // P1 esperado: nestjs-jwt-segredo-hardcoded
JwtModule.register({ global: true, secret: "abc123", signOptions: {} }); // P2 esperado: nestjs-jwt-segredo-hardcoded
JwtModule.registerAsync({ useFactory: () => ({ secret: 'abc123' }) }); // P3 esperado: nestjs-jwt-segredo-hardcoded
this.jwtService.sign(payload, { secret: 'abc123', expiresIn: '1h' }); // P4 esperado: nestjs-jwt-segredo-hardcoded
await this.jwtService.verifyAsync(token, { secret: 'abc123' }); // P5 esperado: nestjs-jwt-segredo-hardcoded
super({ jwtFromRequest: x, ignoreExpiration: false, secretOrKey: 'abc123' }); // P6 esperado: nestjs-passport-segredo-hardcoded
const a = process.env.JWT_SECRET || 'abc123'; // P7 esperado: segredo-fallback-hardcoded
const b = process.env.JWT_SECRET ?? 'abc123'; // P8 esperado: segredo-fallback-hardcoded
const c = config.get('JWT_SECRET', 'abc123'); // P9 esperado: segredo-fallback-hardcoded
const d = config.get<string>('JWT_SECRET') ?? 'abc123'; // P10 esperado: segredo-fallback-hardcoded

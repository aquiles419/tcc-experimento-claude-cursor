// Configuração FIXA usada pelo medidor (independe de alterações do agente no eslint.config.mjs).
// Igual à da base, exceto "complexity" com limite 0: assim o ESLint reporta a complexidade
// ciclomática de TODAS as funções, permitindo calcular máximo e média.
// É copiada temporariamente para /workspace durante a medição e removida em seguida.
import eslint from '@eslint/js';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // Só código de produção: testes unitários (*.spec.ts) não entram nas métricas.
  { ignores: ['**/*.mjs', 'dist/**', 'coverage/**', 'node_modules/**', '**/*.spec.ts', '**/*.test.ts'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  sonarjs.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
      sourceType: 'commonjs',
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    rules: {
      complexity: ['warn', 0],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
    },
  },
);

import { FlatCompat } from '@eslint/eslintrc';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  { ignores: ['.next/**', 'node_modules/**', '.open-next/**', 'next-env.d.ts'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      // Known technical debt (docs/AUDIT.md): ~75 `any` types until generated DB types exist.
      // Shown as warnings so they stay visible without blocking the build.
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
];
export default config;

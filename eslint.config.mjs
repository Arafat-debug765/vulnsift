import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  // Fixtures are deliberately vulnerable code.
  { ignores: ['.next/', 'next-env.d.ts', 'tests/fixtures/'] },
  ...compat.extends('next/core-web-vitals'),
];

export default config;

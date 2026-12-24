import next from 'eslint-config-next/core-web-vitals';

const config = [
  // Fixtures are deliberately vulnerable code.
  { ignores: ['.next/', 'next-env.d.ts', 'tests/fixtures/'] },
  ...next,
];

export default config;

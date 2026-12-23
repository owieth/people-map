/** @type {import("prettier").Config} */
const config = {
  plugins: [require.resolve('prettier-plugin-tailwindcss')],
  tailwindStylesheet: './src/app/globals.css',
  tailwindFunctions: ['cn'],
  singleQuote: true,
  semi: true,
  tabWidth: 2,
  useTabs: false,
  arrowParens: 'avoid',
  trailingComma: 'es5',
};

module.exports = config;

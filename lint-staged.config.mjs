export default {
  '*.{ts,mts,js,mjs}': ['eslint --fix', 'prettier --write'],
  '*.{json,md,yml,yaml}': 'prettier --write',
};

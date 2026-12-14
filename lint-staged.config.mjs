// --no-warn-ignored: the skill evals are excluded from ESLint, and its "file ignored" warning would block the commit.
export default {
  '*.{ts,mts,js,mjs}': ['eslint --fix --max-warnings 0 --no-warn-ignored', 'prettier --write'],
  '*.{json,md,yml,yaml}': 'prettier --write',
};

// Bodies may hold unwrapped paragraphs and long URLs, and subjects often start with an acronym (CI, API,
// BASE_URL); the type, scope and header length rules still apply.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: { 'body-max-line-length': [0], 'footer-max-line-length': [0], 'subject-case': [0] },
};

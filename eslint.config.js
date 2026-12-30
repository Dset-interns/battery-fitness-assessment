// Static checks for the measurement modules: undefined names, unused variables, unreachable and constant-condition code
// (that is how `if (false && ...)` dead code is found), and console output. Run with: npm run lint
import globals from "globals";

export default [
  {
    files: ["web/src/**/*.js", "planned/*.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: { ...globals.browser } },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { args: "none" }],
      "no-unreachable": "error",
      "no-constant-condition": "error",
      "no-console": "error",
      "no-debugger": "error",
    },
  },
  {
    // Tests, tools and end-to-end tests run in Node (the browser code inside page.evaluate callbacks is why the browser globals are listed too).
    files: ["tests/**/*.js", "tools/**/*.mjs", "tools/**/*.js", "e2e/**/*.mjs", "vitest.config.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: { ...globals.node, ...globals.browser } },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
      "no-unreachable": "error",
      "no-debugger": "error",
    },
  },
];

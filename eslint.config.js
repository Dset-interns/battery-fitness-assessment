// Static checks for the measurement modules: undefined names, unused variables, unreachable and constant-condition code
// (that is how `if (false && ...)` dead code is found), and console output. Run with: npm run lint
import globals from "globals";

export default [
  {
    files: ["ios/iphone-pwa/src/**/*.js"],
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
];

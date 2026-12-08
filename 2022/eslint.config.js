const js = require("@eslint/js");
const ts = require("@typescript-eslint/eslint-plugin");

module.exports = [
    { ignores: ["hacking.ts", "**/*.mjs", "eslint.config.js"] },
    js.configs.recommended,
    ...ts.configs["flat/recommended"],
];

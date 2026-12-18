import parser from "@typescript-eslint/parser";

export default [
  {
    files: ["**/*.test.ts", "**/*.spec.ts"],
    languageOptions: {
      parser,
    },
    rules: {
      "max-lines-per-function": ["warn", { max: 80, skipBlankLines: true, skipComments: true }],
      "max-statements": ["warn", 40],
      complexity: ["warn", 10],
    },
  },
];

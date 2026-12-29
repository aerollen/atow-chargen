import parser from "@typescript-eslint/parser";
import { basename } from "node:path";

function titleKey(name) {
  return name.toLowerCase().replace(/\.ts$/, "").replace(/\.(spec|test)$/, "").replace(/[\s._-]/g, "");
}

const noFilenameTitle = {
  create(context) {
    const file = basename(context.filename).replace(/\.(spec|test)\.ts$/, "");
    const names = new Set([file, file.replace(/(?:\.(component|pipe|service)|-model)$/, "")].map(titleKey));

    return {
      CallExpression({ callee, arguments: [title] }) {
        if (!title || callee.property?.name === "each") return;
        if (callee.type === "CallExpression" || callee.type === "TaggedTemplateExpression") {
          callee = callee.callee ?? callee.tag;
        }
        while (callee.type === "MemberExpression") callee = callee.object;
        if (!["describe", "it", "test"].includes(callee.name)) return;
        const text = title.type === "TemplateLiteral" && !title.expressions.length
          ? title.quasis[0].value.cooked : title.value;
        if (typeof text === "string" && names.has(titleKey(text))) {
          context.report({ node: title, message: "Describe the behavior instead of repeating the filename." });
        }
      },
    };
  },
};

export default [
  { ignores: ["coverage/**", "dist/**", "docs/**"] },
  {
    files: ["**/*.test.ts", "**/*.spec.ts"],
    plugins: { local: { rules: { "no-filename-title": noFilenameTitle } } },
    languageOptions: {
      parser,
    },
    rules: {
      "local/no-filename-title": "error",
      "no-restricted-syntax": ["error", {
        selector: "CallExpression[callee.name=/^(describe|it|test)$/] > Literal.arguments[value=/^[A-Z][a-zA-Z0-9]*Component( |$)/]",
        message: "Name the behavior, not the component already identified by the spec file.",
      }],
      "max-lines-per-function": ["warn", { max: 80, skipBlankLines: true, skipComments: true }],
      "max-statements": ["warn", 40],
      complexity: ["warn", 10],
    },
  },
];

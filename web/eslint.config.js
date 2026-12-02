import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

const noInnerHtml = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message: "dangerouslySetInnerHTML is forbidden (threat model F-02).",
};

// NFR-MAINT-010 AC2: widgets UI SDK ships are never hand-rolled from ARIA roles.
const WIDGET_ROLES =
  "alertdialog|combobox|dialog|listbox|menu|menubar|menuitem|menuitemcheckbox|menuitemradio|option|radiogroup|separator|slider|switch|tab|tablist|tabpanel|toolbar|tree|treeitem";
const noHandRolledWidgets = {
  selector: `JSXAttribute[name.name='role'][value.value=/^(${WIDGET_ROLES})$/]`,
  message:
    "Use the UI SDK component through src/components/ui instead of a hand-written ARIA widget (NFR-MAINT-010, ADR-0009).",
};

export default tseslint.config(
  { ignores: ["dist", "coverage", "node_modules"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.strictTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
      jsxA11y.flatConfigs.strict,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: {
        project: ["./tsconfig.app.json", "./tsconfig.node.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["error", { allowConstantExport: true }],
      "no-restricted-syntax": ["error", noInnerHtml, noHandRolledWidgets],
      // NFR-MAINT-010 AC1: feature code uses the styled wrappers in src/components/ui.
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@ui-sdk/react", "@ui-sdk/react/*"],
              message: "Import the wrapper from @/components/ui instead (NFR-MAINT-010).",
            },
          ],
        },
      ],
      "no-eval": "error",
      "no-implied-eval": "error",
    },
  },
  {
    files: ["src/components/ui/**/*.tsx", "src/**/*.test.tsx", "src/test/**"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    // The wrappers are where UI SDK is used directly; widget roles are still never hand-written.
    files: ["src/components/ui/**/*.tsx"],
    rules: {
      "no-restricted-imports": "off",
      "no-restricted-syntax": ["error", noInnerHtml, noHandRolledWidgets],
    },
  },
  {
    files: ["eslint.config.js"],
    extends: [tseslint.configs.disableTypeChecked],
  },
);

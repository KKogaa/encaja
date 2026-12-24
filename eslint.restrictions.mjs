import { defineConfig } from "eslint/config";

const whileLoops = "WhileStatement, DoWhileStatement";
const loops = `:matches(ForStatement, ForInStatement, ForOfStatement, ${whileLoops})`;

export const loopRestrictions = [
  {
    selector: `:matches(${whileLoops})`,
    message:
      "No while loops: use for-of, a bounded for, or an array method (fleet: flat control flow).",
  },
  ...[
    `${loops} ${loops}:not(${loops} :function ${loops})`,
    `${loops} :function ${loops} ${loops}`,
  ].map((selector) => ({
    selector,
    message:
      "No nested loops: move the inner loop into a named function (fleet: flat control flow).",
  })),
];

const propertyName =
  "/(timeout|interval|retries|limit)(_?(ms|seconds))?$|max_?(retries|attempts|tokens|matches|results)$/i";
const limitName =
  "/(timeout|interval|retries|limit)(_?(ms|seconds))?$|max_?(retries|attempts|tokens|matches|results|(\\w*(length|size|bytes)))$/i";
const nonZeroNumber = (path) =>
  `[${path}.type='Literal'][${path}.raw=/^[1-9]/]`;
const message =
  "Hardcoded timeout or limit: read it from configuration, with the default there (fleet: no hardcoded values).";

export const limitRestrictions = [
  `Property[key.name=${propertyName}]${nonZeroNumber("value")}`,
  `VariableDeclarator[id.name=${limitName}]${nonZeroNumber("init")}`,
  `AssignmentPattern[left.name=${limitName}]${nonZeroNumber("right")}`,
  `CallExpression[callee.name=/^set(Timeout|Interval)$/]${nonZeroNumber("arguments.1")}`,
  `CallExpression[callee.object.name='AbortSignal'][callee.property.name='timeout']${nonZeroNumber("arguments.0")}`,
].map((selector) => ({ selector, message }));

export const restrictionConfigs = defineConfig([
  {
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...loopRestrictions,
        ...limitRestrictions,
      ],
    },
  },
  {
    files: ["**/*.test.{ts,tsx}", "tests/**", "**/*.config.{ts,mts,mjs}"],
    rules: { "no-restricted-syntax": ["error", ...loopRestrictions] },
  },
]);

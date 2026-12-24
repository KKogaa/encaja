import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import { restrictionConfigs } from "./eslint.restrictions.mjs";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  ...restrictionConfigs,
  globalIgnores([".next/**", "src/generated/**", "next-env.d.ts"]),
]);

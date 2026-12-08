// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    // Edge Functions Deno ile çalışır (npm:/jsr: içe aktarımları); RN lint kuralları uymaz.
    ignores: ["dist/*", "supabase/functions/*"],
  }
]);

import path from 'path';
import { fileURLToPath } from 'url';

/** @type {string} Resolved path to this config file. */
const __filename = fileURLToPath(import.meta.url);
/** @type {string} Directory containing this config file. */
const __dirname = path.dirname(__filename);

/** @type {string} Foundry package path used for the base URL. */
const s_PACKAGE_ID = 'modules/wiretap-markup';

export default () => {
   /** @type {import('vite').UserConfig} */
   return {
      root: 'src/',
      base: `/${s_PACKAGE_ID}/`,
      publicDir: false,
      cacheDir: '../.vite-cache',

      resolve: {
         alias: {
            '~/': `${path.resolve(__dirname, 'src')}/`,
         },
      },

      build: {
         outDir: path.resolve(__dirname, 'dist'),
         emptyOutDir: false,
         sourcemap: true,
         minify: 'terser',
         terserOptions: { ecma: 2022 },
         target: ['es2022'],
         lib: {
            entry: './index.js',
            formats: ['es'],
            fileName: 'index',
         },
      },
   };
};

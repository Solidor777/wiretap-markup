import path from 'path';
import { fileURLToPath } from 'url';

/** @type {string} Directory containing this config file. */
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default {
   resolve: {
      alias: {
         '~/': `${path.resolve(__dirname, 'src')}/`,
      },
   },
   test: {
      environment: 'node',
      globals: true,
      include: ['tests/unit/**/*.test.js'],
   },
};

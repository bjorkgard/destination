import { fileURLToPath } from 'node:url';
import inertia from '@inertiajs/vite';
import { wayfinder } from '@laravel/vite-plugin-wayfinder';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { bunny } from 'laravel-vite-plugin/fonts';
import { defineConfig, lazyPlugins } from 'vite-plus';

// On exit the Laravel plugin deletes files that a running dev server needs, so tests do without plugins.
const isTest = process.env.VITEST !== undefined;

export default defineConfig({
    plugins: lazyPlugins(() =>
        isTest
            ? []
            : [
                  laravel({
                      input: ['resources/css/app.css', 'resources/js/app.tsx'],
                      refresh: true,
                      fonts: [
                          bunny('Familjen Grotesk', {
                              weights: [400, 500, 600, 700],
                          }),
                          // Only for .game, until no page uses that class.
                          bunny('Instrument Sans', {
                              weights: [400, 500, 600],
                              preload: false,
                          }),
                      ],
                  }),
                  inertia(),
                  react({ compiler: true }),
                  tailwindcss(),
                  wayfinder({
                      formVariants: true,
                      patterns: [
                          'routes/**/*.php',
                          'app/**/Http/**/*.php',
                          'app/Games/**/routes.php',
                      ],
                  }),
              ],
    ),
    server: {
        watch: {
            ignored: [
                '**/.agents/**',
                '**/.claude/**',
                '**/.cursor/**',
                '**/.junie/**',
                '**/vendor/**',
            ],
        },
    },
    test: {
        include: ['resources/js/**/*.test.ts'],
        // Without plugins nothing else tells the tests what @ is.
        alias: {
            '@': fileURLToPath(new URL('./resources/js', import.meta.url)),
        },
    },
    lint: {
        ignorePatterns: [
            'vendor/**',
            'node_modules/**',
            'public/**',
            'bootstrap/ssr/**',
            'tailwind.config.js',
            'resources/js/actions/**',
            'resources/js/components/ui/*',
            'resources/js/routes/**',
            'resources/js/wayfinder/**',
        ],
        options: {
            denyWarnings: true,
            typeAware: true,
        },
    },
    fmt: {
        printWidth: 80,
        tabWidth: 4,
        singleQuote: true,
        semi: true,
        singleAttributePerLine: false,
        htmlWhitespaceSensitivity: 'css',
        ignorePatterns: [
            '.github/**',
            'composer.json',
            'resources/maps/goteborg-geometry.json',
            'tests/Fixtures/maps/goteborg-tracks.json',
            'tests/Fixtures/simulation/trace.json',
            'tests/Fixtures/Games/FourFevers/answers/**',
            'tests/Fixtures/Games/FourFevers/guide.json',
            'resources/js/components/ui/*',
            'resources/views/mail/*',
        ],
        sortTailwindcss: {
            functions: ['clsx', 'cn', 'cva'],
            stylesheet: 'resources/css/app.css',
        },
    },
});

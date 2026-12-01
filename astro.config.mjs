import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';
import { rehypeSectionLayouts } from './src/config/rehype-section-layouts.mjs';

const siteOrigin = 'https://beacox.space';

const themeInitScript = `(function() {
  var t;
  try { t = localStorage.getItem('theme'); } catch {}
  var dark = t === 'dark' || (
    t !== 'light' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
  if (t === 'dark' || t === 'light') {
    document.documentElement.setAttribute('data-theme', t);
  }
  var themeMeta = document.getElementById('theme-color');
  if (themeMeta) {
    themeMeta.setAttribute('content', dark ? '#20221f' : '#faf9f5');
  }
})();`;

const isExternalUrl = (href) => {
  if (!href || !/^https?:\/\//i.test(href)) return false;

  try {
    return new URL(href).origin !== siteOrigin;
  } catch {
    return false;
  }
};

const rehypeExternalLinks = () => (tree) => {
  const visit = (node) => {
    if (node?.type === 'element' && node.tagName === 'a' && isExternalUrl(node.properties?.href)) {
      node.properties.target = '_blank';
      node.properties.rel = 'noopener noreferrer';
    }

    node?.children?.forEach(visit);
  };

  visit(tree);
};

export default defineConfig({
  site: siteOrigin,
  adapter: process.env.VERCEL === '1' ? vercel() : undefined,
  build: {
    inlineStylesheets: 'always',
  },
  experimental: {
    csp: {
      algorithm: 'SHA-256',
      directives: [
        "default-src 'self'",
        "img-src 'self'",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
      ],
    },
  },
  markdown: {
    rehypePlugins: [rehypeSectionLayouts, rehypeExternalLinks],
  },
  integrations: [
    {
      name: 'theme-init-script',
      hooks: {
        'astro:config:setup': ({ injectScript }) => {
          injectScript('head-inline', themeInitScript);
        },
      },
    },
    {
      name: 'project-metadata-route',
      hooks: {
        'astro:route:setup': ({ route }) => {
          if (route.component === 'src/pages/api/projects.json.ts') {
            route.prerender = process.env.VERCEL !== '1';
          }
        },
      },
    },
    sitemap({
      i18n: {
        defaultLocale: 'zh',
        locales: {
          zh: 'zh-CN',
          en: 'en',
        },
      },
    }),
  ],
  i18n: {
    defaultLocale: 'zh',
    locales: ['zh', 'en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
});

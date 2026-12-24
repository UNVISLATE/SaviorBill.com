import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

const secondaryRoadmapPage =
  /^https:\/\/saviorbill\.com\/(?:en\/)?roadmap\/(?:board|graph|archive)(?:\/|$)/;

const ALERT_TITLES = {
  NOTE: { ru: 'Примечание', en: 'Note' },
  TIP: { ru: 'Совет', en: 'Tip' },
  IMPORTANT: { ru: 'Важно', en: 'Important' },
  WARNING: { ru: 'Внимание', en: 'Warning' },
  CAUTION: { ru: 'Осторожно', en: 'Caution' }
};

// Convert GitHub-style alerts (`> [!NOTE]` ...) into styled callout blocks.
function rehypeGithubAlerts() {
  return (tree, file) => {
    const filePath = String(file?.path || file?.history?.[0] || '').replace(/\\/g, '/');
    const isEn = filePath.includes('/en/');

    const transform = (node) => {
      if (!node || !Array.isArray(node.children)) return;
      node.children = node.children.map((child) => {
        transform(child);
        if (child.type !== 'element' || child.tagName !== 'blockquote') return child;
        const children = child.children || [];
        const pIndex = children.findIndex((part) => part.type === 'element' && part.tagName === 'p');
        if (pIndex === -1) return child;
        const first = children[pIndex];
        const firstChild = first.children?.[0];
        if (!firstChild || firstChild.type !== 'text') return child;
        const match = firstChild.value.match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*\r?\n?/i);
        if (!match) return child;

        const kind = match[1].toUpperCase();
        const rest = firstChild.value.slice(match[0].length);
        const nextChildren = [];
        if (rest) {
          nextChildren.push({ ...firstChild, value: rest.replace(/^\s+/, '') });
        }
        nextChildren.push(...first.children.slice(1));
        const content = [];
        if (nextChildren.length > 0) {
          content.push({ ...first, children: nextChildren });
        }
        content.push(
          ...children
            .slice(pIndex + 1)
            .filter((part) => !(part.type === 'text' && !part.value.trim()))
        );

        return {
          type: 'element',
          tagName: 'div',
          properties: { className: ['callout', `callout-${kind.toLowerCase()}`] },
          children: [
            {
              type: 'element',
              tagName: 'div',
              properties: { className: ['callout-title'] },
              children: [{ type: 'text', value: (isEn ? ALERT_TITLES[kind].en : ALERT_TITLES[kind].ru) }]
            },
            ...content
          ]
        };
      });
    };
    transform(tree);
  };
}

// Wrap markdown tables in a horizontal scroll container so they can fill the
// full available width on desktop while still scrolling on narrow screens.
function rehypeWrapTables() {
  return (tree) => {
    const walk = (node) => {
      if (!node || !Array.isArray(node.children)) return;
      node.children = node.children.map((child) => {
        walk(child);
        if (child.type === 'element' && child.tagName === 'table') {
          const firstRow = child.children
            ?.find((part) => part.type === 'element' && (part.tagName === 'thead' || part.tagName === 'tbody'))
            ?.children?.find((row) => row.type === 'element' && row.tagName === 'tr');
          const cols = firstRow?.children?.filter(
            (cell) => cell.type === 'element' && (cell.tagName === 'th' || cell.tagName === 'td')
          ).length || 0;
          child.properties = {
            ...(child.properties || {}),
            'data-cols': String(cols)
          };
          if (cols >= 3) {
            const minWidth = Math.min(cols * 150, 900);
            child.properties.style = `min-width:${minWidth}px`;
          }
          return {
            type: 'element',
            tagName: 'div',
            properties: { className: ['table-scroll'] },
            children: [child]
          };
        }
        return child;
      });
    };
    walk(tree);
  };
}

// https://astro.build/config
export default defineConfig({
  site: 'https://saviorbill.com',
  markdown: {
    rehypePlugins: [rehypeGithubAlerts, rehypeWrapTables]
  },
  i18n: {
    defaultLocale: 'ru',
    locales: ['ru', 'en'],
    routing: {
      prefixDefaultLocale: false
    }
  },
  integrations: [
    react(),
    sitemap({
      filter: (page) =>
        !page.startsWith('https://saviorbill.com/ru/') &&
        !page.includes('/canvas-lab') &&
        !secondaryRoadmapPage.test(page),
      customPages: [
        'https://saviorbill.com/llms.txt',
        'https://saviorbill.com/.well-known/ai-catalog.json',
        'https://saviorbill.com/rss.xml',
        'https://saviorbill.com/en/rss.xml'
      ],
      i18n: {
        defaultLocale: 'ru',
        locales: {
          ru: 'ru-RU',
          en: 'en-US'
        }
      }
    })
  ],
  vite: {
    plugins: [tailwindcss()]
  }
});

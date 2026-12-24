import { getCollection, render } from 'astro:content';
import { DOCS_INDEX_SLUG, docLangFromId, docSlugFromId } from '../utils/docs';
import { stripMarkdown } from '../utils/search-text';

const rawDocs = import.meta.glob('../content/docs/**/*.{md,mdx}', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>;

export async function GET() {
  const allDocs = await getCollection('docs');
  const entries = [];

  for (const doc of allDocs) {
    const lang = docLangFromId(doc.id);
    if (!lang) continue;
    const slug = docSlugFromId(doc.id);
    if (slug === DOCS_INDEX_SLUG) continue;

    const { headings } = await render(doc);
    const idPath = doc.id.replace(/\\/g, '/');
    const rawKey = Object.keys(rawDocs).find((key) => {
      const normalized = key.replace(/\\/g, '/');
      return (
        normalized.endsWith(`/content/docs/${idPath}.md`) ||
        normalized.endsWith(`/content/docs/${idPath}.mdx`)
      );
    });
    const raw = rawKey ? rawDocs[rawKey] : '';

    entries.push({
      lang,
      slug,
      title: doc.data.title,
      description: doc.data.description ?? '',
      section: doc.data.section,
      headings: headings
        .filter((heading) => heading.depth >= 2 && heading.depth <= 4)
        .map((heading) => ({
          text: heading.text,
          slug: heading.slug,
          depth: heading.depth
        })),
      body: stripMarkdown(raw)
    });
  }

  return new Response(JSON.stringify({ entries }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}

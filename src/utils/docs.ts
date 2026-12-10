import rawSections from '../content/data/docs-sections.json';

export type Lang = 'ru' | 'en';
export type DocsSortMode = 'manual' | 'title' | 'date';
export type DocSectionId = string;

export interface DocSectionConfig {
  id: string;
  order: number;
  sort: DocsSortMode;
  title: Record<Lang, string>;
  description?: Record<Lang, string>;
}

export interface DocLike {
  section: string;
  order: number;
  slug: string;
  title?: string;
  date?: string | Date;
}

const configured = ((rawSections.sections ?? []) as DocSectionConfig[]).slice();

export const DOC_SECTIONS: DocSectionConfig[] = configured.sort((a, b) => a.order - b.order);

export const DOC_SECTION_IDS = DOC_SECTIONS.map((section) => section.id) as [string, ...string[]];

const sectionById = new Map(DOC_SECTIONS.map((section) => [section.id, section]));

export function getSection(id: string): DocSectionConfig | undefined {
  return sectionById.get(id);
}

function sectionRank(id: string): number {
  return sectionById.get(id)?.order ?? Number.MAX_SAFE_INTEGER;
}

function sortMode(id: string): DocsSortMode {
  return sectionById.get(id)?.sort ?? 'manual';
}

function timestamp(value: string | Date | undefined): number {
  if (!value) return 0;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function compareDocs(a: DocLike, b: DocLike, lang: Lang = 'ru'): number {
  const bySection = sectionRank(a.section) - sectionRank(b.section);
  if (bySection !== 0) return bySection;

  const mode = sortMode(a.section);
  if (mode === 'title') {
    const byTitle = (a.title ?? '').localeCompare(b.title ?? '', lang, { sensitivity: 'base' });
    if (byTitle !== 0) return byTitle;
  } else if (mode === 'date') {
    const byDate = timestamp(b.date) - timestamp(a.date);
    if (byDate !== 0) return byDate;
  }

  if (a.order !== b.order) return a.order - b.order;
  return a.slug.localeCompare(b.slug);
}

export function sortDocs<T extends DocLike>(docs: readonly T[], lang: Lang = 'ru'): T[] {
  return [...docs].sort((a, b) => compareDocs(a, b, lang));
}

export function groupDocs<T extends DocLike>(docs: readonly T[], lang: Lang = 'ru') {
  return DOC_SECTIONS.map((section) => ({
    ...section,
    docs: sortDocs(
      docs.filter((doc) => doc.section === section.id),
      lang
    ),
  })).filter((section) => section.docs.length > 0);
}

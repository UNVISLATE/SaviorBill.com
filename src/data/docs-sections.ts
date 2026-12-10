export const DOC_SECTIONS = [
  {
    id: 'getting-started',
    order: 10,
    title: { ru: 'Начало работы', en: 'Getting Started' },
  },
  {
    id: 'lua',
    order: 20,
    title: { ru: 'Интеграции и Lua', en: 'Integrations & Lua' },
  },
  {
    id: 'sbuisdk',
    order: 30,
    title: { ru: 'Server-Driven UI (sbuiSDK)', en: 'Server-Driven UI (sbuiSDK)' },
  },
] as const;

export type DocSectionId = (typeof DOC_SECTIONS)[number]['id'];

export const DOC_SECTION_IDS = DOC_SECTIONS.map((section) => section.id) as [
  DocSectionId,
  ...DocSectionId[],
];

export interface DocLike {
  section: DocSectionId;
  order: number;
  slug: string;
}

const sectionRank = new Map(DOC_SECTIONS.map((section) => [section.id, section.order]));

export function compareDocs(a: DocLike, b: DocLike): number {
  const bySection =
    (sectionRank.get(a.section) ?? Number.MAX_SAFE_INTEGER) -
    (sectionRank.get(b.section) ?? Number.MAX_SAFE_INTEGER);
  if (bySection !== 0) return bySection;
  if (a.order !== b.order) return a.order - b.order;
  return a.slug.localeCompare(b.slug);
}

export function sortDocs<T extends DocLike>(docs: readonly T[]): T[] {
  return [...docs].sort(compareDocs);
}

export function groupDocs<T extends DocLike>(docs: readonly T[]) {
  return DOC_SECTIONS.map((section) => ({
    ...section,
    docs: sortDocs(docs.filter((doc) => doc.section === section.id)),
  })).filter((section) => section.docs.length > 0);
}

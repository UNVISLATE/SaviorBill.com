import fs from 'node:fs';
import path from 'node:path';
import { getCollection, render } from 'astro:content';
import repositories from '../content/data/repositories.json';
import communityScripts from '../content/data/community-scripts.json';
import releasesCache from '../generated/releases-cache.json';
import { DOC_SECTIONS, DOCS_INDEX_SLUG, docLangFromId, docSlugFromId } from '../utils/docs';
import { getMilestoneItems, getRoadmapModel, ROADMAP_STATUS_META } from '../lib/roadmap';
import { getLocalePath } from '../i18n/ui';
import { clipSearchText, stripMarkdown } from '../utils/search-text';

type Lang = 'ru' | 'en';
type SiteSearchKind = 'page' | 'doc' | 'blog' | 'hub' | 'release' | 'roadmap';

interface SiteSearchEntry {
  lang: Lang;
  kind: SiteSearchKind;
  title: string;
  description: string;
  href: string;
  meta: string;
  body: string;
  headings?: { text: string; slug: string; depth: number }[];
  codeTerms?: string;
}

const rawDocs = import.meta.glob('../content/docs/**/*.{md,mdx}', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>;

const rawBlog = import.meta.glob('../content/blog/**/*.{md,mdx}', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>;

function findRaw(map: Record<string, string>, contentDir: string, id: string): string {
  const idPath = id.replace(/\\/g, '/');
  const key = Object.keys(map).find((candidate) => {
    const normalized = candidate.replace(/\\/g, '/');
    return (
      normalized.endsWith(`/content/${contentDir}/${idPath}.md`) ||
      normalized.endsWith(`/content/${contentDir}/${idPath}.mdx`)
    );
  });
  return key ? map[key] : '';
}

const LABELS: Record<Lang, Record<string, string>> = {
  ru: {
    page: 'Страницы',
    docs: 'Документация',
    blog: 'Блог',
    hub: 'Hub',
    releases: 'Релизы',
    roadmap: 'Дорожная карта',
    milestone: 'Этап'
  },
  en: {
    page: 'Pages',
    docs: 'Documentation',
    blog: 'Blog',
    hub: 'Hub',
    releases: 'Releases',
    roadmap: 'Roadmap',
    milestone: 'Milestone'
  }
};

const entries: SiteSearchEntry[] = [];

function addEntry(entry: SiteSearchEntry) {
  entries.push({
    ...entry,
    title: clipSearchText(entry.title, 300),
    description: clipSearchText(entry.description, 600),
    body: clipSearchText(entry.body)
  });
}

/* ------------------------------------------------------------------ */
/* Static pages                                                        */
/* ------------------------------------------------------------------ */

const staticPages: Record<Lang, Array<{ title: string; description: string; path: string; body: string }>> = {
  ru: [
    {
      title: 'SaviorBill — биллинг и движок продаж на вашем сервере',
      description:
        'SaviorBill — событийно-ориентированная self-hosted платформа биллинга и движок магазина: мультивалютный баланс, Server-Driven UI (sbuiSDK) и изолированная Lua-песочница.',
      path: '/',
      body: 'self-hosted биллинг billing платформа витрина digital storefront продажа цифровых товаров VPN SaaS хостинг лицензионные ключи платежи ЮKassa CryptoBot Marzban Lua 5.4 sbuiSDK Server-Driven UI FastAPI Docker GHCR без комиссий установка быстрый старт преимущества сравнение сценарии использования экосистема интеграции'
    },
    {
      title: 'Блог и статьи',
      description:
        'Инженерные разборы, архитектура биллинга, гайды по интеграции и новости платформы SaviorBill.',
      path: '/blog',
      body: 'блог статьи инженерные разборы архитектура биллинга гайды интеграция новости платформы RSS'
    },
    {
      title: 'Hub — модули, плагины и интеграции',
      description:
        'Открытый каталог расширений, эквайрингов, Lua-модулей и манифестов Server-Driven UI (sbuiSDK) для SaviorBill.',
      path: '/hub',
      body: 'каталог модулей плагины расширения эквайринг интеграции lua скрипты manifest sbuiSDK marzban yookassa cryptobot скачать архив zip сообщество'
    },
    {
      title: 'Релизы и сборки',
      description:
        'Каталог релизов всех репозиториев экосистемы SaviorBill, списки изменений и связанные Docker-образы из GHCR.',
      path: '/releases',
      body: 'релизы сборки releases changelog список изменений docker образы ghcr saviorbill sbpersonalaccountclient sbuisdk github'
    },
    {
      title: 'Дорожная карта',
      description:
        'План развития SaviorBill: активные этапы, задачи, привязка к GitHub Issues и зависимости.',
      path: '/roadmap',
      body: 'дорожная карта roadmap план развития этапы задачи milestones зависимости доска граф архив'
    },
    {
      title: 'Дорожная карта: доска задач',
      description: 'Активные задачи SaviorBill по статусам и областям.',
      path: '/roadmap/board',
      body: 'дорожная карта доска задач board статусы области фильтры поиск'
    },
    {
      title: 'Дорожная карта: граф зависимостей',
      description: 'Граф зависимостей активных этапов и задач SaviorBill.',
      path: '/roadmap/graph',
      body: 'дорожная карта граф зависимостей graph mermaid этапы задачи'
    },
    {
      title: 'Архив дорожной карты',
      description: 'Завершённые версии SaviorBill: список этапов и выполненных задач.',
      path: '/roadmap/archive',
      body: 'архив дорожной карты завершённые версии релизы выполненные задачи'
    },
    {
      title: 'Демо-стенды SaviorBill',
      description:
        'Протестируйте реальный инстанс SaviorBill вживую: админ-панель управления биллингом и клиентский кабинет.',
      path: '/demo',
      body: 'демо live demo стенды песочница sandbox админ панель admin panel личный кабинет client portal demo demouser'
    },
    {
      title: 'Правовая информация и лицензия',
      description:
        'Условия использования исходного кода, лицензия SaviorBill Source-Available и коммерческие условия.',
      path: '/legal/license',
      body: 'лицензия legal license правовая информация source-available polyform shield apache 2.0 условия использования коммерческое использование'
    }
  ],
  en: [
    {
      title: 'SaviorBill — Self-Hosted Billing & Digital Commerce Engine',
      description:
        'SaviorBill is an event-driven self-hosted billing engine & digital commerce storefront with multi-currency balance, Server-Driven UI, and isolated Lua runtime.',
      path: '/',
      body: 'self-hosted billing platform storefront digital commerce VPN SaaS hosting license keys payments YooKassa CryptoBot Marzban Lua 5.4 sbuiSDK Server-Driven UI FastAPI Docker GHCR zero commissions quickstart deployment features comparison use cases ecosystem integrations'
    },
    {
      title: 'Blog & Engineering Notes',
      description:
        'Engineering deep-dives, billing architecture, integration guides, and platform updates.',
      path: '/blog',
      body: 'blog articles engineering deep-dives billing architecture integration guides platform updates news RSS'
    },
    {
      title: 'Hub — Modules, Plugins & Integrations',
      description:
        'Open marketplace of extensions, payment gateways, Lua modules, and sbuiSDK manifests for SaviorBill.',
      path: '/hub',
      body: 'marketplace catalog modules plugins extensions payment gateways integrations lua scripts manifest sbuiSDK marzban yookassa cryptobot download archive zip community'
    },
    {
      title: 'Releases & Builds',
      description:
        'Release catalog for all SaviorBill ecosystem repositories, changelogs, and linked GHCR container builds.',
      path: '/releases',
      body: 'releases builds release notes changelog docker images ghcr saviorbill sbpersonalaccountclient sbuisdk github'
    },
    {
      title: 'Roadmap',
      description:
        'SaviorBill development plan: active milestones, tasks, linked GitHub issues, and dependencies.',
      path: '/roadmap',
      body: 'roadmap development plan milestones tasks dependencies board graph archive'
    },
    {
      title: 'Roadmap: task board',
      description: 'Active SaviorBill tasks grouped by status and area.',
      path: '/roadmap/board',
      body: 'roadmap task board statuses areas filters search'
    },
    {
      title: 'Roadmap: dependency graph',
      description: 'Dependency graph of active SaviorBill milestones and tasks.',
      path: '/roadmap/graph',
      body: 'roadmap dependency graph mermaid milestones tasks'
    },
    {
      title: 'Roadmap archive',
      description: 'Completed SaviorBill releases: milestone history and delivered work items.',
      path: '/roadmap/archive',
      body: 'roadmap archive completed releases milestone history delivered work items'
    },
    {
      title: 'SaviorBill Demo',
      description:
        'Test a live SaviorBill instance: billing Admin Panel and Customer Portal.',
      path: '/demo',
      body: 'demo live sandbox stands admin panel customer portal login demo demouser read-only'
    },
    {
      title: 'Legal & License',
      description:
        'Terms of use, SaviorBill Source-Available licensing, and commercial usage guidelines.',
      path: '/legal/license',
      body: 'legal license terms source-available polyform shield apache 2.0 commercial usage guidelines'
    }
  ]
};

for (const lang of ['ru', 'en'] as const) {
  for (const page of staticPages[lang]) {
    addEntry({
      lang,
      kind: 'page',
      title: page.title,
      description: page.description,
      href: getLocalePath(page.path, lang),
      meta: LABELS[lang].page,
      body: `${page.title} ${page.description} ${page.body} ${page.path}`
    });
  }
}

/* ------------------------------------------------------------------ */
/* Documentation                                                       */
/* ------------------------------------------------------------------ */

const sectionTitle = new Map(DOC_SECTIONS.map((section) => [section.id, section.title]));
const allDocs = await getCollection('docs');

for (const doc of allDocs) {
  const lang = docLangFromId(doc.id);
  if (!lang) continue;
  const slug = docSlugFromId(doc.id);
  const { headings } = await render(doc);
  const raw = findRaw(rawDocs, 'docs', doc.id);
  const section = sectionTitle.get(doc.data.section);
  const normalizedHeadings = headings
    .filter((heading) => heading.depth >= 2 && heading.depth <= 4)
    .map((heading) => ({ text: heading.text, slug: heading.slug, depth: heading.depth }));
  const isIndex = slug === DOCS_INDEX_SLUG;
  const href = isIndex ? getLocalePath('/docs', lang) : getLocalePath(`/docs/${slug}`, lang);
  const meta = isIndex
    ? LABELS[lang].docs
    : `${LABELS[lang].docs} · ${section ? section[lang] : doc.data.section}`;
  const codeTerms = clipSearchText(
    Array.from(raw.matchAll(/`([^`\n]+)`/g))
      .map((match) => match[1])
      .join(' '),
    2500
  );

  addEntry({
    lang,
    kind: 'doc',
    title: doc.data.title,
    description: doc.data.description ?? '',
    href,
    meta,
    body: `${doc.data.title} ${doc.data.description ?? ''} ${normalizedHeadings.map((h) => h.text).join(' ')} ${stripMarkdown(raw)}`,
    headings: normalizedHeadings,
    codeTerms
  });
}

/* ------------------------------------------------------------------ */
/* Blog                                                                */
/* ------------------------------------------------------------------ */

const allPosts = await getCollection('blog');

for (const post of allPosts) {
  const parts = post.id.split('/');
  const lang = parts[0];
  if (lang !== 'ru' && lang !== 'en') continue;
  const slug = parts.slice(1).join('/').replace(/\.(md|mdx)$/, '');
  const raw = findRaw(rawBlog, 'blog', post.id);
  const tags = (post.data.tags || []).join(' ');
  const faq = (post.data.faq || []).map((item) => `${item.question} ${item.answer}`).join(' ');
  const body = stripMarkdown(raw);
  const date = typeof post.data.date === 'string' ? post.data.date : post.data.date.toISOString().split('T')[0];

  addEntry({
    lang,
    kind: 'blog',
    title: post.data.title,
    description: post.data.description,
    href: getLocalePath(`/blog/${slug}`, lang),
    meta: `${LABELS[lang].blog} · ${date}${tags ? ` · #${tags.split(' ').slice(0, 3).join(' #')}` : ''}`,
    body: `${post.data.title} ${post.data.description} ${post.data.author || ''} ${tags} ${faq} ${body}`
  });
}

/* ------------------------------------------------------------------ */
/* Hub                                                                 */
/* ------------------------------------------------------------------ */

interface HubItem {
  id?: string;
  slug?: string;
  name?: string;
  category?: string;
  author?: string;
  version?: string;
  type?: string;
  description?: string;
  tags?: string[];
  actions?: string[];
  settings_form?: Array<{ label?: string; description?: string; options?: Array<{ label?: string }> }>;
  readmeText?: string;
}

const hubItems: HubItem[] = [];
const hubDir = path.resolve('src/content/hub');

if (fs.existsSync(hubDir)) {
  for (const dir of fs.readdirSync(hubDir, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const manifestPath = path.join(hubDir, dir.name, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as HubItem;
      const readmeFile = fs
        .readdirSync(path.join(hubDir, dir.name))
        .find((file) => file.toLowerCase().startsWith('readme'));
      const readmeText = readmeFile
        ? stripMarkdown(fs.readFileSync(path.join(hubDir, dir.name, readmeFile), 'utf-8'))
        : '';
      hubItems.push({ ...manifest, id: manifest.id || manifest.slug || dir.name, readmeText });
    } catch {
      // ignore malformed manifests
    }
  }
}

for (const script of communityScripts as HubItem[]) {
  hubItems.push(script);
}

const seenHub = new Set<string>();
for (const item of hubItems) {
  const id = item.id || item.slug;
  if (!id || seenHub.has(id)) continue;
  seenHub.add(id);

  const name = item.name || id;
  const settingsText = (item.settings_form || [])
    .map((field) => `${field.label || ''} ${field.description || ''} ${(field.options || []).map((o) => o.label || '').join(' ')}`)
    .join(' ');
  const body = `${name} ${id} ${item.description || ''} ${item.category || ''} ${item.author || ''} ${item.type || ''} ${(item.tags || []).join(' ')} ${(item.actions || []).join(' ')} ${settingsText} ${item.readmeText || ''}`;
  const metaSuffix = [item.category, item.version ? `v${item.version}` : ''].filter(Boolean).join(' · ');

  for (const lang of ['ru', 'en'] as const) {
    addEntry({
      lang,
      kind: 'hub',
      title: name,
      description: item.description || `${name} — SaviorBill Hub`,
      href: getLocalePath(`/hub/${id}`, lang),
      meta: `${LABELS[lang].hub}${metaSuffix ? ` · ${metaSuffix}` : ''}`,
      body
    });
  }
}

/* ------------------------------------------------------------------ */
/* Releases                                                            */
/* ------------------------------------------------------------------ */

interface CachedRelease {
  tagName: string;
  name?: string;
  body?: string;
  publishedAt?: string;
  prerelease?: boolean;
  containers?: Array<{ name?: string; label?: string; image?: string; tag?: string }>;
}

interface CachedRepo {
  id: string;
  releases?: CachedRelease[];
}

const releaseCache =
  ((releasesCache as { repositories?: Record<string, CachedRepo> }).repositories || {}) as Record<string, CachedRepo>;

for (const repo of repositories) {
  const cachedReleases = releaseCache[repo.id]?.releases || [];
  const repoBody = `${repo.name} ${repo.owner}/${repo.repo} ${repo.badge.ru} ${repo.badge.en} ${repo.description.ru} ${repo.description.en} ${(repo.containers || [])
    .map((container) => `${container.label} ${container.name} ${container.image}`)
    .join(' ')} ${cachedReleases.map((release) => release.tagName).join(' ')}`;

  for (const lang of ['ru', 'en'] as const) {
    addEntry({
      lang,
      kind: 'release',
      title: `${repo.name} — ${lang === 'ru' ? 'Релизы' : 'Releases'}`,
      description: repo.description[lang],
      href: getLocalePath(`/releases/${repo.id}`, lang),
      meta: `${LABELS[lang].releases} · ${repo.badge[lang]}`,
      body: repoBody
    });
  }

  for (const release of cachedReleases) {
    const releaseTag = release.tagName;
    const releaseBody = stripMarkdown(release.body || '');
    const containersText = (release.containers || [])
      .map((container) => `${container.label || ''} ${container.name || ''} ${container.image || ''} ${container.tag || ''}`)
      .join(' ');
    const date = release.publishedAt ? release.publishedAt.slice(0, 10) : '';
    const hrefPath = `/releases/${repo.id}/${releaseTag}`;

    for (const lang of ['ru', 'en'] as const) {
      const description =
        lang === 'ru'
          ? `Релиз ${release.name || releaseTag} (${releaseTag}) для ${repo.name}: список изменений и связанные образы контейнеров.`
          : `Release ${release.name || releaseTag} (${releaseTag}) for ${repo.name}: changelog and linked container builds.`;
      addEntry({
        lang,
        kind: 'release',
        title: `${repo.name} ${releaseTag}`,
        description,
        href: getLocalePath(hrefPath, lang),
        meta: `${LABELS[lang].releases} · ${repo.name}${date ? ` · ${date}` : ''}${release.prerelease ? ' · prerelease' : ''}`,
        body: `${repo.name} ${releaseTag} ${release.name || ''} ${description} ${date} ${releaseBody.slice(0, 4500)} ${containersText}`
      });
    }
  }
}

/* ------------------------------------------------------------------ */
/* Roadmap                                                             */
/* ------------------------------------------------------------------ */

const roadmapModel = getRoadmapModel();

for (const lang of ['ru', 'en'] as const) {
  const roadmapHref = getLocalePath('/roadmap', lang);

  for (const milestone of roadmapModel.milestones) {
    const items = getMilestoneItems(roadmapModel, milestone.id);
    if (items.length === 0) continue;
    const completed = roadmapModel.completedMilestoneIds.has(milestone.id);
    const version = milestone.version || milestone.id;
    const milestoneHref = completed
      ? getLocalePath(`/roadmap/archive/${version}`, lang)
      : `${roadmapHref}#milestone-${milestone.id}`;
    const summary = milestone.summary?.[lang] || items.map((item) => item.title[lang]).join('; ');

    addEntry({
      lang,
      kind: 'roadmap',
      title: milestone.title[lang],
      description: summary,
      href: milestoneHref,
      meta: `${LABELS[lang].roadmap} · ${version || LABELS[lang].milestone}`,
      body: `${milestone.title[lang]} ${summary} ${items
        .map((item) => `${item.title[lang]} ${item.description[lang]} ${item.id} ${item.area}`)
        .join(' ')}`
    });

    for (const item of items) {
      const statusLabel = ROADMAP_STATUS_META[item.status]?.[lang] || item.status;
      const itemHref = completed ? `${getLocalePath(`/roadmap/archive/${version}`, lang)}#${item.id}` : `${roadmapHref}#${item.id}`;
      addEntry({
        lang,
        kind: 'roadmap',
        title: item.title[lang],
        description: item.description[lang],
        href: itemHref,
        meta: `${LABELS[lang].roadmap} · ${version || milestone.title[lang]} · ${statusLabel}`,
        body: `${item.title[lang]} ${item.description[lang]} ${item.id} ${item.area} ${item.repo || ''} ${statusLabel} ${milestone.title[lang]}`
      });
    }
  }
}

export async function GET() {
  return new Response(JSON.stringify({ entries }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}

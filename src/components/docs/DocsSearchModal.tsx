import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import './DocsSearchModal.css';

interface SearchHeading {
  text: string;
  slug: string;
  depth: number;
}

interface SearchEntry {
  lang: 'ru' | 'en';
  slug: string;
  title: string;
  description: string;
  section: string;
  headings: SearchHeading[];
  body: string;
}

interface DocsSearchSection {
  id: string;
  title: string;
  docs: { slug: string; title: string }[];
}

interface Props {
  lang: 'ru' | 'en';
  sections: DocsSearchSection[];
}

interface SearchResult {
  key: string;
  kind: 'doc' | 'heading';
  href: string;
  title: string;
  meta: string;
  snippet?: string;
}

let indexPromise: Promise<SearchEntry[]> | null = null;

function loadSearchIndex(): Promise<SearchEntry[]> {
  if (!indexPromise) {
    indexPromise = fetch('/docs-search.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: { entries?: SearchEntry[] }) => data.entries ?? [])
      .catch((err) => {
        indexPromise = null;
        throw err;
      });
  }
  return indexPromise;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenize(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/\s+/)
        .map((token) => token.trim())
        .filter(Boolean)
    )
  ).sort((a, b) => b.length - a.length);
}

function highlightParts(text: string, tokens: string[]): Array<{ text: string; mark: boolean }> {
  if (!tokens.length || !text) return [{ text, mark: false }];
  const re = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts: Array<{ text: string; mark: boolean }> = [];
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), mark: false });
    if (match[0]) parts.push({ text: match[0], mark: true });
    last = match.index + match[0].length;
    if (match[0].length === 0) re.lastIndex += 1;
  }
  if (last < text.length) parts.push({ text: text.slice(last), mark: false });
  return parts;
}

function Highlighted({ text, tokens }: { text: string; tokens: string[] }) {
  return (
    <>
      {highlightParts(text, tokens).map((part, idx) =>
        part.mark ? (
          <mark key={idx} className="docs-search-mark">
            {part.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part.text}</React.Fragment>
        )
      )}
    </>
  );
}

function buildSnippet(body: string, description: string, query: string, tokens: string[]): string {
  const lowerBody = body.toLowerCase();
  const lowerFull = query.toLowerCase();
  let idx = lowerFull ? lowerBody.indexOf(lowerFull) : -1;
  if (idx === -1) {
    for (const token of tokens) {
      idx = lowerBody.indexOf(token);
      if (idx !== -1) break;
    }
  }
  if (idx === -1) return description || body.slice(0, 170);

  const radius = 78;
  const start = Math.max(0, idx - radius);
  const end = Math.min(body.length, idx + radius + 40);
  let snippet = body.slice(start, end).trim();
  if (start > 0) snippet = `…${snippet}`;
  if (end < body.length) snippet = `${snippet}…`;
  return snippet;
}

const ICON_SEARCH = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path strokeLinecap="round" d="m20 20-3.5-3.5" />
  </svg>
);

const ICON_DOC = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M14 2v6h6M8 13h8M8 17h5" />
  </svg>
);

const ICON_HEADING = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 4v16M18 4v16M6 12h12" />
  </svg>
);

const ICON_ARROW = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export default function DocsSearchModal({ lang, sections }: Props) {
  const ru = lang === 'ru';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [loadingIndex, setLoadingIndex] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const loadingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const sectionTitles = useMemo(() => {
    const map = new Map<string, string>();
    sections.forEach((section) => map.set(section.id, section.title));
    return map;
  }, [sections]);

  const quickDocs = useMemo(
    () =>
      sections
        .flatMap((section) =>
          section.docs
            .filter((doc) => ['quickstart', 'env', 'lua-contracts', 'lua-manifest', 'lua-api', 'sbuisdk-components'].includes(doc.slug))
            .map((doc) => ({ section, doc }))
        )
        .slice(0, 6),
    [sections]
  );

  // Open triggers: button with data-docs-search-open, custom event from mobile menu, hotkeys.
  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-docs-search-open]')) {
        event.preventDefault();
        setOpen(true);
      }
    };
    const onCustomOpen = () => setOpen(true);
    const onSiteOpen = () => setOpen(false);
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target?.isContentEditable);
      if (event.key === '/' && !typing && !open) {
        event.preventDefault();
        setOpen(true);
        return;
      }
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        setOpen(false);
      }
    };

    document.addEventListener('click', onDocumentClick);
    window.addEventListener('docs-search:open', onCustomOpen as EventListener);
    window.addEventListener('site-search:open', onSiteOpen as EventListener);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      window.removeEventListener('docs-search:open', onCustomOpen as EventListener);
      window.removeEventListener('site-search:open', onSiteOpen as EventListener);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Lock page scroll while the dialog is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      document.body.style.overflow = prev;
      window.clearTimeout(timer);
    };
  }, [open]);

  // Lazy-load the search index the first time the dialog opens.
  useEffect(() => {
    if (!open || entries || loadingRef.current) return;
    let cancelled = false;
    loadingRef.current = true;
    setLoadingIndex(true);
    loadSearchIndex()
      .then((data) => {
        if (!cancelled) {
          setEntries(data);
          setLoadError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        loadingRef.current = false;
        if (!cancelled) setLoadingIndex(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, entries, retryTick]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const trimmed = query.trim();
  const isActive = trimmed.length >= 2;
  const tokens = useMemo(() => tokenize(trimmed), [trimmed]);

  const results = useMemo<SearchResult[]>(() => {
    if (!isActive || !entries) return [];
    const langEntries = entries.filter((entry) => entry.lang === lang);
    const lowerFull = trimmed.toLowerCase();

    type RankedDoc = {
      entry: SearchEntry;
      score: number;
      headingMatches: SearchHeading[];
    };

    const ranked: RankedDoc[] = [];

    for (const entry of langEntries) {
      const sectionTitle = sectionTitles.get(entry.section) ?? entry.section;
      const titleLower = entry.title.toLowerCase();
      const descLower = entry.description.toLowerCase();
      const bodyLower = entry.body.toLowerCase();
      const sectionLower = sectionTitle.toLowerCase();

      const headingMatches = entry.headings.filter((heading) => {
        const h = heading.text.toLowerCase();
        return h.includes(lowerFull) || tokens.every((token) => h.includes(token));
      });

      const hay = `${titleLower} ${descLower} ${sectionLower} ${bodyLower} ${entry.headings.map((h) => h.text.toLowerCase()).join(' ')}`;
      if (!tokens.every((token) => hay.includes(token))) continue;

      let score = 0;
      if (titleLower.includes(lowerFull)) score += 140;
      if (titleLower === lowerFull) score += 160;
      if (tokens.every((token) => titleLower.includes(token))) score += 70;
      for (const token of tokens) {
        if (titleLower.includes(token)) score += 28;
        if (descLower.includes(token)) score += 12;
        if (sectionLower.includes(token)) score += 8;
      }
      for (const heading of entry.headings) {
        const h = heading.text.toLowerCase();
        if (h.includes(lowerFull)) score += 26;
        else if (tokens.every((token) => h.includes(token))) score += 14;
      }
      const bodyFirstHit = bodyLower.indexOf(lowerFull);
      if (bodyFirstHit !== -1) score += 16;
      for (const token of tokens) {
        const pos = bodyLower.indexOf(token);
        if (pos !== -1) score += 4;
      }

      ranked.push({
        entry,
        score,
        headingMatches: headingMatches
          .sort((a, b) => a.depth - b.depth)
          .slice(0, 3)
      });
    }

    ranked.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title, lang));

    const docResults: SearchResult[] = [];
    const headingResults: SearchResult[] = [];
    const baseHref = (slug: string) => (lang === 'ru' ? `/docs/${slug}` : `/en/docs/${slug}`);

    for (const item of ranked.slice(0, 10)) {
      const { entry } = item;
      const sectionTitle = sectionTitles.get(entry.section) ?? entry.section;
      docResults.push({
        key: `doc-${entry.slug}`,
        kind: 'doc',
        href: baseHref(entry.slug),
        title: entry.title,
        meta: `${sectionTitle} · ${baseHref(entry.slug)}`,
        snippet: buildSnippet(entry.body, entry.description, trimmed, tokens)
      });
      for (const heading of item.headingMatches) {
        if (headingResults.length >= 8) break;
        headingResults.push({
          key: `heading-${entry.slug}-${heading.slug}`,
          kind: 'heading',
          href: `${baseHref(entry.slug)}#${heading.slug}`,
          title: heading.text,
          meta: `${sectionTitle} · ${entry.title}`
        });
      }
    }

    return [...docResults.slice(0, 7), ...headingResults.slice(0, 8)];
  }, [isActive, entries, lang, sectionTitles, trimmed, tokens]);

  const clampedIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : -1;

  const docResults = results.filter((r) => r.kind === 'doc');
  const headingResults = results.filter((r) => r.kind === 'heading');

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!results.length) return;
      setActiveIndex((prev) => (Math.min(prev, results.length - 1) + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!results.length) return;
      setActiveIndex(
        (prev) => (Math.min(prev, results.length - 1) - 1 + results.length) % results.length
      );
    } else if (event.key === 'Enter') {
      if (clampedIndex >= 0) {
        event.preventDefault();
        const link = document.getElementById(`docs-search-result-${clampedIndex}`) as HTMLAnchorElement | null;
        link?.click();
      }
    }
  };

  const onBackdropMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) setOpen(false);
  };

  const showIndexSkeleton = open && isActive && !entries && (loadingIndex || !loadError);
  const showEmpty =
    open && isActive && Boolean(entries) && !loadingIndex && !loadError && results.length === 0;

  const renderResult = (result: SearchResult, index: number) => (
    <a
      key={result.key}
      id={`docs-search-result-${index}`}
      href={result.href}
      role="option"
      aria-selected={index === clampedIndex}
      className={`docs-search-item${index === clampedIndex ? ' is-active' : ''}`}
      onMouseEnter={() => setActiveIndex(index)}
      onClick={() => setOpen(false)}
    >
      <span className={`docs-search-item-icon ${result.kind}`}>
        {result.kind === 'doc' ? ICON_DOC : ICON_HEADING}
      </span>
      <span className="docs-search-item-body">
        <span className="docs-search-item-title">
          <Highlighted text={result.title} tokens={tokens} />
        </span>
        <span className="docs-search-item-meta">
          <Highlighted text={result.meta} tokens={tokens} />
        </span>
        {result.snippet && (
          <span className="docs-search-item-snippet">
            <Highlighted text={result.snippet} tokens={tokens} />
          </span>
        )}
      </span>
      <span className="docs-search-item-arrow">{ICON_ARROW}</span>
    </a>
  );

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            className="docs-search-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onMouseDown={onBackdropMouseDown}
          >
            <motion.div
              className="docs-search-dialog"
              role="dialog"
              aria-modal="true"
              aria-label={ru ? 'Поиск по документации' : 'Search documentation'}
              initial={{ opacity: 0, y: -10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.985 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="docs-search-row">
                <span className="docs-search-row-icon">{ICON_SEARCH}</span>
                <input
                  ref={inputRef}
                  type="search"
                  className="docs-search-input"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={onInputKeyDown}
                  placeholder={ru ? 'Поиск по документации...' : 'Search documentation...'}
                  aria-label={ru ? 'Поиск по документации' : 'Search documentation'}
                  role="combobox"
                  aria-expanded={isActive && results.length > 0}
                  aria-controls="docs-search-results"
                  aria-autocomplete="list"
                  aria-activedescendant={clampedIndex >= 0 ? `docs-search-result-${clampedIndex}` : undefined}
                  autoComplete="off"
                  spellCheck={false}
                />
                {isActive && !entries && !loadError && <span className="docs-search-spinner" aria-hidden="true" />}
                {query && (
                  <button
                    type="button"
                    className="docs-search-clear"
                    onClick={() => {
                      setQuery('');
                      setActiveIndex(0);
                      inputRef.current?.focus();
                    }}
                    aria-label={ru ? 'Очистить запрос' : 'Clear query'}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                )}
                <kbd className="docs-search-kbd docs-search-esc">Esc</kbd>
                <button
                  type="button"
                  className="docs-search-close"
                  onClick={() => setOpen(false)}
                  aria-label={ru ? 'Закрыть поиск' : 'Close search'}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>

              <div
                className="docs-search-results"
                id="docs-search-results"
                role="listbox"
                aria-label={ru ? 'Результаты поиска' : 'Search results'}
              >
                {!isActive && (
                  <div className="docs-search-initial">
                    <p className="docs-search-hint">
                      {ru
                        ? 'Введите минимум 2 символа, чтобы найти документ или раздел'
                        : 'Type at least 2 characters to find a document or section'}
                    </p>
                    {quickDocs.length > 0 && (
                      <div className="docs-search-quick">
                        <span className="docs-search-group-title">
                          {ru ? 'Быстрый переход' : 'Quick links'}
                        </span>
                        <div className="docs-search-chips">
                          {quickDocs.map(({ doc }) => (
                            <a
                              key={doc.slug}
                              href={lang === 'ru' ? `/docs/${doc.slug}` : `/en/docs/${doc.slug}`}
                              className="docs-search-chip"
                              onClick={() => setOpen(false)}
                            >
                              {ICON_DOC}
                              <span>{doc.title}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                    {sections.length > 0 && (
                      <div className="docs-search-quick">
                        <span className="docs-search-group-title">
                          {ru ? 'Разделы документации' : 'Documentation sections'}
                        </span>
                        <div className="docs-search-chips">
                          {sections.map((section) => (
                            <button
                              key={section.id}
                              type="button"
                              className="docs-search-chip"
                              onClick={() => {
                                setQuery(section.title);
                                setActiveIndex(0);
                                inputRef.current?.focus();
                              }}
                            >
                              <span>{section.title}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {showIndexSkeleton && (
                  <div className="docs-search-skeleton-list" aria-hidden="true">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="docs-search-skeleton-row">
                        <span className="docs-search-skeleton-icon" />
                        <span className="docs-search-skeleton-body">
                          <span className="docs-search-skeleton-line w1" />
                          <span className="docs-search-skeleton-line w2" />
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {loadError && (
                  <div className="docs-search-error">
                    <span>{ru ? 'Не удалось загрузить индекс поиска' : 'Failed to load search index'}</span>
                    <button
                      type="button"
                      className="docs-search-retry"
                      onClick={() => {
                        setLoadError(false);
                        setEntries(null);
                        setRetryTick((v) => v + 1);
                      }}
                    >
                      {ru ? 'Повторить' : 'Retry'}
                    </button>
                  </div>
                )}

                {isActive && entries && !loadError && docResults.length > 0 && (
                  <div className="docs-search-group">
                    <div className="docs-search-group-header">
                      <span className="docs-search-group-title">{ru ? 'Документы' : 'Documents'}</span>
                      <span className="docs-search-group-count">{docResults.length}</span>
                    </div>
                    {docResults.map((result) => renderResult(result, results.indexOf(result)))}
                  </div>
                )}

                {isActive && entries && !loadError && headingResults.length > 0 && (
                  <div className="docs-search-group">
                    <div className="docs-search-group-header">
                      <span className="docs-search-group-title">{ru ? 'Разделы' : 'Sections'}</span>
                      <span className="docs-search-group-count">{headingResults.length}</span>
                    </div>
                    {headingResults.map((result) => renderResult(result, results.indexOf(result)))}
                  </div>
                )}

                {showEmpty && (
                  <div className="docs-search-empty">
                    <span className="docs-search-empty-icon">{ICON_SEARCH}</span>
                    <h3>{ru ? 'Ничего не найдено' : 'Nothing found'}</h3>
                    <p>
                      {ru
                        ? 'Проверьте запрос или попробуйте другое название'
                        : 'Check your query or try a different term'}
                    </p>
                  </div>
                )}
              </div>

              <div className="docs-search-footer">
                <div className="docs-search-hints">
                  <span className="docs-search-hint-item">
                    <kbd className="docs-search-kbd">↑</kbd>
                    <kbd className="docs-search-kbd">↓</kbd>
                    {ru ? 'выбрать' : 'select'}
                  </span>
                  <span className="docs-search-hint-item">
                    <kbd className="docs-search-kbd">Enter</kbd>
                    {ru ? 'открыть' : 'open'}
                  </span>
                  <span className="docs-search-hint-item docs-search-hint-desktop">
                    <kbd className="docs-search-kbd">Esc</kbd>
                    {ru ? 'закрыть' : 'close'}
                  </span>
                </div>
                {isActive && entries && results.length > 0 && (
                  <span className="docs-search-count">
                    {ru ? `Найдено: ${results.length}` : `${results.length} found`}
                  </span>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

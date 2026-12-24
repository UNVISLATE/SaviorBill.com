import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import './SiteSearchModal.css';

interface SearchHeading {
  text: string;
  slug: string;
  depth: number;
}

interface SearchEntry {
  lang: 'ru' | 'en';
  kind: 'page' | 'doc' | 'blog' | 'hub' | 'release' | 'roadmap';
  title: string;
  description: string;
  href: string;
  meta: string;
  body: string;
  headings?: SearchHeading[];
  codeTerms?: string;
}

interface Props {
  lang: 'ru' | 'en';
}

interface SearchResult {
  key: string;
  kind: SearchEntry['kind'];
  href: string;
  title: string;
  meta: string;
  snippet?: string;
}

let indexPromise: Promise<SearchEntry[]> | null = null;

function loadSearchIndex(): Promise<SearchEntry[]> {
  if (!indexPromise) {
    indexPromise = fetch('/site-search.json')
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
          <mark key={idx} className="site-search-mark">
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

const ICON_ARROW = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const KIND_ICONS: Record<SearchEntry['kind'], React.ReactNode> = {
  page: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" d="M3 12h18M12 3c2.6 2.7 4 5.8 4 9s-1.4 6.3-4 9c-2.6-2.7-4-5.8-4-9s1.4-6.3 4-9z" />
    </svg>
  ),
  doc: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M14 2v6h6M8 13h8M8 17h5" />
    </svg>
  ),
  blog: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  ),
  hub: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M11 4a2 2 0 1 1 4 0v1a1 1 0 0 0 1 1h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1a2 2 0 1 0 0 4h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-1a2 2 0 1 0-4 0v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-3a1 1 0 0 0-1-1H4a2 2 0 1 1 0-4h1a1 1 0 0 0 1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 0 1-1V4z" />
    </svg>
  ),
  release: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 0 1 0 2.828l-7 7a2 2 0 0 1-2.828 0l-7-7A1.994 1.994 0 0 1 3 12V7a4 4 0 0 1 4-4z" />
    </svg>
  ),
  roadmap: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 0 1 3 16.382V5.618a1 1 0 0 1 1.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0 0 21 18.382V7.618a1 1 0 0 0-.553-.894L15 4m0 13V4m0 0L9 7" />
    </svg>
  )
};

const KIND_WEIGHT: Record<SearchEntry['kind'], number> = {
  page: 10,
  doc: 12,
  blog: 8,
  hub: 8,
  release: 5,
  roadmap: 3
};

export default function SiteSearchModal({ lang }: Props) {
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

  const quickLinks = useMemo(
    () =>
      ru
        ? [
            { kind: 'doc' as const, label: 'Документация', href: '/docs' },
            { kind: 'doc' as const, label: 'Быстрый старт', href: '/docs/quickstart' },
            { kind: 'hub' as const, label: 'Hub', href: '/hub' },
            { kind: 'blog' as const, label: 'Блог', href: '/blog' },
            { kind: 'release' as const, label: 'Релизы', href: '/releases' },
            { kind: 'roadmap' as const, label: 'Дорожная карта', href: '/roadmap' },
            { kind: 'page' as const, label: 'Демо', href: '/demo' }
          ]
        : [
            { kind: 'doc' as const, label: 'Documentation', href: '/en/docs' },
            { kind: 'doc' as const, label: 'Quickstart', href: '/en/docs/quickstart' },
            { kind: 'hub' as const, label: 'Hub', href: '/en/hub' },
            { kind: 'blog' as const, label: 'Blog', href: '/en/blog' },
            { kind: 'release' as const, label: 'Releases', href: '/en/releases' },
            { kind: 'roadmap' as const, label: 'Roadmap', href: '/en/roadmap' },
            { kind: 'page' as const, label: 'Demo', href: '/en/demo' }
          ],
    [ru]
  );

  // Open triggers: header button with data-site-search-open, custom event, Ctrl/Cmd+K (layout-independent).
  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-site-search-open]')) {
        event.preventDefault();
        window.dispatchEvent(new Event('site-search:open'));
      }
    };
    const onCustomOpen = () => setOpen(true);
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const isKeyK = event.code === 'KeyK' || key === 'k' || key === 'л';
      if ((event.metaKey || event.ctrlKey) && isKeyK && !event.altKey) {
        event.preventDefault();
        if (open) {
          setOpen(false);
        } else {
          window.dispatchEvent(new Event('site-search:open'));
        }
        return;
      }
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        setOpen(false);
      }
    };

    document.addEventListener('click', onDocumentClick);
    window.addEventListener('site-search:open', onCustomOpen as EventListener);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      window.removeEventListener('site-search:open', onCustomOpen as EventListener);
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

    type RankedEntry = { entry: SearchEntry; score: number };
    const ranked: RankedEntry[] = [];

    for (const entry of langEntries) {
      const titleLower = entry.title.toLowerCase();
      const descLower = entry.description.toLowerCase();
      const metaLower = entry.meta.toLowerCase();
      const bodyLower = entry.body.toLowerCase();
      const headingsLower = (entry.headings || []).map((heading) => heading.text.toLowerCase()).join(' ');
      const codeLower = (entry.codeTerms || '').toLowerCase();
      const hay = `${titleLower} ${descLower} ${metaLower} ${headingsLower} ${bodyLower} ${codeLower}`;

      if (!tokens.every((token) => hay.includes(token))) continue;

      let score = KIND_WEIGHT[entry.kind] || 0;
      if (titleLower === lowerFull) score += 280;
      else if (titleLower.includes(lowerFull)) score += 160;
      if (tokens.length > 1 && tokens.every((token) => titleLower.includes(token))) score += 80;
      if (descLower.includes(lowerFull)) score += 32;
      if (metaLower.includes(lowerFull)) score += 20;
      if (codeLower && codeLower.includes(lowerFull)) {
        const codeHits = codeLower.split(lowerFull).length - 1;
        score += 52 + Math.min(codeHits, 5) * 6;
      }

      for (const token of tokens) {
        if (titleLower.includes(token)) score += 34;
        if (descLower.includes(token)) score += 14;
        if (metaLower.includes(token)) score += 8;
        if (headingsLower.includes(token)) score += 14;
        if (codeLower.includes(token)) score += 18;
        if (bodyLower.includes(token)) score += 5;
      }
      for (const heading of entry.headings || []) {
        const h = heading.text.toLowerCase();
        if (h.includes(lowerFull)) score += 24;
        else if (tokens.every((token) => h.includes(token))) score += 12;
      }
      if (lowerFull && bodyLower.includes(lowerFull)) {
        const bodyHits = bodyLower.split(lowerFull).length - 1;
        score += 12 + Math.min(bodyHits, 5) * 3;
      }

      ranked.push({ entry, score });
    }

    ranked.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title, lang));

    return ranked.slice(0, 12).map(({ entry }, index) => ({
      key: `${entry.kind}-${entry.href}-${index}`,
      kind: entry.kind,
      href: entry.href,
      title: entry.title,
      meta: entry.meta,
      snippet: buildSnippet(entry.body, entry.description, trimmed, tokens)
    }));
  }, [isActive, entries, lang, trimmed, tokens]);

  const finalResults = results;
  const clampedIndex = finalResults.length > 0 ? Math.min(activeIndex, finalResults.length - 1) : -1;

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!finalResults.length) return;
      setActiveIndex((prev) => (Math.min(prev, finalResults.length - 1) + 1) % finalResults.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!finalResults.length) return;
      setActiveIndex(
        (prev) => (Math.min(prev, finalResults.length - 1) - 1 + finalResults.length) % finalResults.length
      );
    } else if (event.key === 'Enter') {
      if (clampedIndex >= 0) {
        event.preventDefault();
        const link = document.getElementById(`site-search-result-${clampedIndex}`) as HTMLAnchorElement | null;
        link?.click();
      }
    }
  };

  const onBackdropMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) setOpen(false);
  };

  const showIndexSkeleton = open && isActive && !entries && (loadingIndex || !loadError);
  const showEmpty =
    open && isActive && Boolean(entries) && !loadingIndex && !loadError && finalResults.length === 0;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            className="site-search-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onMouseDown={onBackdropMouseDown}
          >
            <motion.div
              className="site-search-dialog"
              role="dialog"
              aria-modal="true"
              aria-label={ru ? 'Поиск по сайту' : 'Search the site'}
              initial={{ opacity: 0, y: -10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.985 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="site-search-row">
                <span className="site-search-row-icon">{ICON_SEARCH}</span>
                <input
                  ref={inputRef}
                  type="search"
                  className="site-search-input"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={onInputKeyDown}
                  placeholder={ru ? 'Поиск по сайту...' : 'Search the site...'}
                  aria-label={ru ? 'Поиск по сайту' : 'Search the site'}
                  role="combobox"
                  aria-expanded={isActive && finalResults.length > 0}
                  aria-controls="site-search-results"
                  aria-autocomplete="list"
                  aria-activedescendant={clampedIndex >= 0 ? `site-search-result-${clampedIndex}` : undefined}
                  autoComplete="off"
                  spellCheck={false}
                />
                {isActive && !entries && !loadError && <span className="site-search-spinner" aria-hidden="true" />}
                {query && (
                  <button
                    type="button"
                    className="site-search-clear"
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
                <kbd className="site-search-kbd site-search-esc">Esc</kbd>
                <button
                  type="button"
                  className="site-search-close"
                  onClick={() => setOpen(false)}
                  aria-label={ru ? 'Закрыть поиск' : 'Close search'}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>

              <div
                className="site-search-results"
                id="site-search-results"
                role="listbox"
                aria-label={ru ? 'Результаты поиска' : 'Search results'}
              >
                {!isActive && (
                  <div className="site-search-initial">
                    <p className="site-search-hint">
                      {ru
                        ? 'Введите минимум 2 символа, чтобы найти страницу, документацию, статью, модуль или релиз'
                        : 'Type at least 2 characters to find pages, docs, articles, modules or releases'}
                    </p>
                    <div className="site-search-quick">
                      <span className="site-search-group-title">{ru ? 'Быстрый переход' : 'Quick links'}</span>
                      <div className="site-search-chips">
                        {quickLinks.map((link) => (
                          <a
                            key={link.href}
                            href={link.href}
                            className="site-search-chip"
                            onClick={() => setOpen(false)}
                          >
                            {KIND_ICONS[link.kind]}
                            <span>{link.label}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {showIndexSkeleton && (
                  <div className="site-search-skeleton-list" aria-hidden="true">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div key={idx} className="site-search-skeleton-row">
                        <span className="site-search-skeleton-icon" />
                        <span className="site-search-skeleton-body">
                          <span className="site-search-skeleton-line w1" />
                          <span className="site-search-skeleton-line w2" />
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {loadError && (
                  <div className="site-search-error">
                    <span>{ru ? 'Не удалось загрузить индекс поиска' : 'Failed to load the search index'}</span>
                    <button
                      type="button"
                      className="site-search-retry"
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

                {isActive && entries && !loadError && finalResults.length > 0 && (
                  <div className="site-search-group">
                    <div className="site-search-group-header">
                      <span className="site-search-group-title">{ru ? 'Результаты' : 'Results'}</span>
                      <span className="site-search-group-count">{finalResults.length}</span>
                    </div>
                    {finalResults.map((result, index) => (
                      <a
                        key={result.key}
                        id={`site-search-result-${index}`}
                        href={result.href}
                        role="option"
                        aria-selected={index === clampedIndex}
                        className={`site-search-item${index === clampedIndex ? ' is-active' : ''}`}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => setOpen(false)}
                      >
                        <span className={`site-search-item-icon ${result.kind}`}>
                          {KIND_ICONS[result.kind]}
                        </span>
                        <span className="site-search-item-body">
                          <span className="site-search-item-title">
                            <Highlighted text={result.title} tokens={tokens} />
                          </span>
                          <span className="site-search-item-meta">
                            <Highlighted text={result.meta} tokens={tokens} />
                          </span>
                          {result.snippet && (
                            <span className="site-search-item-snippet">
                              <Highlighted text={result.snippet} tokens={tokens} />
                            </span>
                          )}
                        </span>
                        <span className="site-search-item-arrow">{ICON_ARROW}</span>
                      </a>
                    ))}
                  </div>
                )}

                {showEmpty && (
                  <div className="site-search-empty">
                    <span className="site-search-empty-icon">{ICON_SEARCH}</span>
                    <h3>{ru ? 'Ничего не найдено' : 'Nothing found'}</h3>
                    <p>
                      {ru
                        ? 'Проверьте запрос или попробуйте другое название'
                        : 'Check your query or try a different term'}
                    </p>
                  </div>
                )}
              </div>

              <div className="site-search-footer">
                <div className="site-search-hints">
                  <span className="site-search-hint-item">
                    <kbd className="site-search-kbd">↑</kbd>
                    <kbd className="site-search-kbd">↓</kbd>
                    {ru ? 'выбрать' : 'select'}
                  </span>
                  <span className="site-search-hint-item">
                    <kbd className="site-search-kbd">Enter</kbd>
                    {ru ? 'открыть' : 'open'}
                  </span>
                  <span className="site-search-hint-item site-search-hint-desktop">
                    <kbd className="site-search-kbd">Esc</kbd>
                    {ru ? 'закрыть' : 'close'}
                  </span>
                  <span className="site-search-hint-item site-search-hint-desktop">
                    <kbd className="site-search-kbd">Ctrl K</kbd>
                    {ru ? 'поиск по сайту' : 'site search'}
                  </span>
                </div>
                {isActive && entries && finalResults.length > 0 && (
                  <span className="site-search-count">
                    {ru ? `Найдено: ${finalResults.length}` : `${finalResults.length} found`}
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

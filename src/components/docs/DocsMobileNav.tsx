import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import './DocsMobileNav.css';

interface NavDoc {
  slug: string;
  title: string;
}

interface NavSection {
  id: string;
  title: string;
  docs: NavDoc[];
}

interface Props {
  lang: 'ru' | 'en';
  currentSlug: string;
  isIndex?: boolean;
  sections: NavSection[];
}

const ICON_MENU = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);

const ICON_SEARCH = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path strokeLinecap="round" d="m20 20-3.5-3.5" />
  </svg>
);

const ICON_X = (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
  </svg>
);

const ICON_CHEVRON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
  </svg>
);

const ICON_DOC = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M14 2v6h6M8 13h8M8 17h5" />
  </svg>
);

const ICON_ARROW = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export default function DocsMobileNav({ lang, currentSlug, isIndex = false, sections }: Props) {
  const ru = lang === 'ru';
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const docsHref = (slug: string) => (lang === 'ru' ? `/docs/${slug}` : `/en/docs/${slug}`);
  const homeHref = lang === 'ru' ? '/' : '/en';

  const currentTitle = useMemo(() => {
    if (isIndex || currentSlug === 'index') {
      return ru ? 'Документация' : 'Documentation';
    }
    for (const section of sections) {
      const match = section.docs.find((doc) => doc.slug === currentSlug);
      if (match) return match.title;
    }
    return ru ? 'Документация' : 'Documentation';
  }, [currentSlug, isIndex, ru, sections]);

  useEffect(() => {
    if (!open) return;
    const next: Record<string, boolean> = {};
    for (const section of sections) {
      next[section.id] = isIndex || section.docs.some((doc) => doc.slug === currentSlug);
    }
    setOpenGroups(next);
  }, [open, isIndex, currentSlug, sections]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const timer = window.setTimeout(() => {
      const active = scrollRef.current?.querySelector('[data-active="true"]') as HTMLElement | null;
      active?.scrollIntoView({ block: 'center' });
    }, 260);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
    };
  }, [open]);

  const openSearch = () => {
    setOpen(false);
    window.setTimeout(() => window.dispatchEvent(new Event('docs-search:open')), 40);
  };

  const overlay =
    mounted
      ? createPortal(
          <AnimatePresence>
            {open && (
            <motion.div
              key="docs-mobile-overlay"
              className="docs-mobile-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              role="dialog"
              aria-modal="true"
              aria-label={ru ? 'Меню документации' : 'Documentation menu'}
            >
              <div className="docs-mobile-topbar">
                <a href={homeHref} className="docs-mobile-brand" onClick={() => setOpen(false)}>
                  <img src="/logo.svg" alt="SaviorBill" />
                  <span>
                    Savior<span>Bill</span>
                  </span>
                </a>
                <button
                  type="button"
                  className="docs-mobile-icon-btn"
                  onClick={() => setOpen(false)}
                  aria-label={ru ? 'Закрыть меню' : 'Close menu'}
                >
                  {ICON_X}
                </button>
              </div>

              <button type="button" className="docs-mobile-search-trigger" onClick={openSearch}>
                <span className="docs-mobile-search-icon">{ICON_SEARCH}</span>
                <span className="docs-mobile-search-placeholder">
                  {ru ? 'Поиск по документации...' : 'Search documentation...'}
                </span>
              </button>

              <div className="docs-mobile-scroll" ref={scrollRef}>
                <nav className="docs-mobile-nav" aria-label={ru ? 'Разделы документации' : 'Documentation sections'}>
                  {sections.map((section, sectionIndex) => {
                    const isOpen = openGroups[section.id] ?? false;
                    return (
                      <div className="docs-mobile-group" key={section.id}>
                        <button
                          type="button"
                          className="docs-mobile-group-head"
                          onClick={() =>
                            setOpenGroups((prev) => ({ ...prev, [section.id]: !isOpen }))
                          }
                          aria-expanded={isOpen}
                        >
                          <span className="docs-mobile-group-title">{section.title}</span>
                          <span className="docs-mobile-group-meta">
                            <span className="docs-mobile-group-count">{section.docs.length}</span>
                            <motion.span
                              className="docs-mobile-group-chevron"
                              animate={{ rotate: isOpen ? 0 : -90 }}
                              transition={{ duration: 0.2 }}
                            >
                              {ICON_CHEVRON}
                            </motion.span>
                          </span>
                        </button>

                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              key="content"
                              className="docs-mobile-group-content"
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                            >
                              <ul className="docs-mobile-links">
                                {section.docs.map((doc, docIndex) => {
                                  const active = !isIndex && doc.slug === currentSlug;
                                  return (
                                    <motion.li
                                      key={doc.slug}
                                      data-active={active ? 'true' : 'false'}
                                      initial={{ opacity: 0, x: -20 }}
                                      animate={{ opacity: 1, x: 0 }}
                                      transition={{
                                        duration: 0.28,
                                        delay: Math.min(sectionIndex * 0.05 + docIndex * 0.035, 0.26),
                                        ease: [0.16, 1, 0.3, 1]
                                      }}
                                    >
                                      <a
                                        href={docsHref(doc.slug)}
                                        className={`docs-mobile-link${active ? ' is-active' : ''}`}
                                        onClick={() => setOpen(false)}
                                        aria-current={active ? 'page' : undefined}
                                      >
                                        <span className="docs-mobile-link-icon">{ICON_DOC}</span>
                                        <span className="docs-mobile-link-text">{doc.title}</span>
                                        <span className="docs-mobile-link-arrow">{ICON_ARROW}</span>
                                      </a>
                                    </motion.li>
                                  );
                                })}
                              </ul>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </nav>
              </div>

              <div className="docs-mobile-foot">
                <span>SaviorBill Documentation</span>
              </div>
            </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <div className="docs-mobile-toolbar">
        <button
          type="button"
          className="docs-mobile-menu-btn"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-label={ru ? 'Открыть меню документации' : 'Open docs navigation'}
        >
          <span className="docs-mobile-menu-icon">{ICON_MENU}</span>
          <span className="docs-mobile-menu-label">{ru ? 'Меню документации' : 'Docs menu'}</span>
          <span className="docs-mobile-menu-current">{currentTitle}</span>
          <span className="docs-mobile-menu-chevron">{ICON_CHEVRON}</span>
        </button>
        <button
          type="button"
          className="docs-mobile-search-btn"
          data-docs-search-open
          aria-label={ru ? 'Поиск по документации' : 'Search documentation'}
        >
          {ICON_SEARCH}
        </button>
      </div>
      {overlay}
    </>
  );
}

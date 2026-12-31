import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import './SiteMobileNav.css';

type IconKey = 'docs' | 'blog' | 'hub' | 'releases' | 'roadmap';

interface NavLinkItem {
  label: string;
  href: string;
  active: boolean;
  icon: IconKey;
}

interface Props {
  lang: 'ru' | 'en';
  targetLang: 'ru' | 'en';
  switchLangUrl: string;
  homeHref: string;
  links: NavLinkItem[];
  demoHref: string;
  demoActive?: boolean;
  githubUrl: string;
}

const ICONS: Record<IconKey, React.ReactNode> = {
  docs: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
    </svg>
  ),
  blog: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1m2 13a2 2 0 0 1-2-2V7m2 13a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
    </svg>
  ),
  hub: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M11 4a2 2 0 1 1 4 0v1a1 1 0 0 0 1 1h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1a2 2 0 1 0 0 4h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-1a2 2 0 1 0-4 0v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-3a1 1 0 0 0-1-1H4a2 2 0 1 1 0-4h1a1 1 0 0 0 1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 0 1-1V4z" />
    </svg>
  ),
  releases: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 0 1 0 2.828l-7 7a2 2 0 0 1-2.828 0l-7-7A1.994 1.994 0 0 1 3 12V7a4 4 0 0 1 4-4z" />
    </svg>
  ),
  roadmap: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 0 1 3 16.382V5.618a1 1 0 0 1 1.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0 0 21 18.382V7.618a1 1 0 0 0-.553-.894L15 4m0 13V4m0 0L9 7" />
    </svg>
  )
};

const ICON_GITHUB = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"
    />
  </svg>
);

const ICON_MENU = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);

const ICON_X = (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
  </svg>
);

const ICON_SNOWFLAKE = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12h20M12 2v20M20 16l-4-4 4-4M4 8l4 4-4 4M16 4l-4 4-4-4M8 20l4-4 4 4" />
  </svg>
);

const ICON_SUN = (
  <svg className="site-mobile-theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364-.707-.707M6.343 6.343l-.707-.707m12.728 0-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" />
  </svg>
);

const ICON_MOON = (
  <svg className="site-mobile-theme-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 0 1 8.646 3.646 9.003 9.003 0 0 0 12 21a9.003 9.003 0 0 0 8.354-5.646z" />
  </svg>
);

export default function SiteMobileNav({
  lang,
  targetLang,
  switchLangUrl,
  homeHref,
  links,
  demoHref,
  demoActive = false,
  githubUrl
}: Props) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const ru = lang === 'ru';

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggleTheme = () => {
    const btn = document.getElementById('theme-toggle-btn') as HTMLButtonElement | null;
    btn?.click();
  };

  const overlay =
    mounted
      ? createPortal(
          <AnimatePresence>
            {open && (
            <motion.div
              key="site-mobile-overlay"
              className="site-mobile-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              role="dialog"
              aria-modal="true"
              aria-label={ru ? 'Меню сайта' : 'Site menu'}
            >
              <div className="site-mobile-topbar">
                <a href={homeHref} className="site-mobile-brand" onClick={() => setOpen(false)}>
                  <img src="/logo.svg" alt="SaviorBill" />
                  <span>
                    Savior<span>Bill</span>
                  </span>
                </a>
                <div className="site-mobile-topbar-actions">
                  <button
                    type="button"
                    className="site-mobile-top-btn site-mobile-theme"
                    onClick={toggleTheme}
                    aria-label={ru ? 'Переключить тему' : 'Toggle theme'}
                    title={ru ? 'Переключить тему' : 'Toggle theme'}
                  >
                    {ICON_SUN}
                    {ICON_MOON}
                  </button>
                  <a
                    href={switchLangUrl}
                    className="site-mobile-top-btn site-mobile-lang"
                    title="Switch language"
                    onClick={() => setOpen(false)}
                  >
                    {targetLang.toUpperCase()}
                  </a>
                  <button
                    type="button"
                    className="site-mobile-top-btn"
                    onClick={() => setOpen(false)}
                    aria-label={ru ? 'Закрыть меню' : 'Close menu'}
                  >
                    {ICON_X}
                  </button>
                </div>
              </div>

              <nav className="site-mobile-nav" aria-label={ru ? 'Основная навигация' : 'Main navigation'}>
                {links.map((link, index) => (
                  <motion.div
                    key={link.href}
                    initial={{ opacity: 0, x: -24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.28, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <a
                      href={link.href}
                      className={`site-mobile-nav-link${link.active ? ' is-active' : ''}`}
                      onClick={() => setOpen(false)}
                      aria-current={link.active ? 'page' : undefined}
                    >
                      <span className="site-mobile-nav-icon">{ICONS[link.icon]}</span>
                      <span>{link.label}</span>
                      <span className="site-mobile-nav-arrow">→</span>
                    </a>
                  </motion.div>
                ))}

                <motion.div
                  className="site-mobile-actions"
                  initial={{ opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{
                    duration: 0.28,
                    delay: links.length * 0.06,
                    ease: [0.16, 1, 0.3, 1]
                  }}
                >
                  <a
                    href={demoHref}
                    className={`site-mobile-action${demoActive ? ' is-active' : ''}`}
                    onClick={() => setOpen(false)}
                  >
                    <span className="site-mobile-demo-snow" aria-hidden="true">{ICON_SNOWFLAKE}</span>
                    <span>{ru ? 'Демо' : 'Live Demo'}</span>
                    <span className="site-mobile-action-arrow">→</span>
                  </a>
                  <a
                    href={githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="site-mobile-action"
                    onClick={() => setOpen(false)}
                  >
                    <span className="site-mobile-action-icon">{ICON_GITHUB}</span>
                    <span>GitHub Repository</span>
                    <span className="site-mobile-action-arrow">↗</span>
                  </a>
                </motion.div>
              </nav>

              <div className="site-mobile-foot">
                <span>SaviorBill</span>
              </div>
            </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        className="header-btn site-mobile-trigger size-9 rounded-xl bg-[oklch(0.24_0_0)] hover:bg-[oklch(0.28_0_0)] text-white items-center justify-center transition-all shrink-0 cursor-pointer"
        onClick={() => setOpen(true)}
        aria-label={ru ? 'Открыть меню' : 'Open menu'}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        {ICON_MENU}
      </button>
      {overlay}
    </>
  );
}

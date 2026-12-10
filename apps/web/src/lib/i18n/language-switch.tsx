//apps/web/src/lib/i18n/language-switch.tsx
import { cn } from '@/lib/utils';
import { LANGUAGES } from './languages';
import { useLanguage } from './language-store';

/**
 * "English | বাংলা": two plain words, the chosen one in bold. The names are written in their own
 * language and are never translated.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const { language, setLanguage } = useLanguage();
  return (
    <div
      role="group"
      aria-label="Language / ভাষা"
      translate="no"
      className={cn('inline-flex items-center text-sm', className)}
    >
      {LANGUAGES.map((entry, index) => (
        <span key={entry.code} className="inline-flex items-center">
          {index > 0 ? <span aria-hidden="true" className="mx-1.5 h-4 w-px bg-border" /> : null}
          <button
            type="button"
            lang={entry.htmlLang}
            aria-pressed={language === entry.code}
            onClick={() => setLanguage(entry.code)}
            className={cn(
              'rounded px-1 py-0.5 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
              language === entry.code ? 'font-bold text-foreground' : 'text-muted-foreground',
            )}
          >
            {entry.name}
          </button>
        </span>
      ))}
    </div>
  );
}

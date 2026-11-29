import { GlobeIcon } from "../page/icons.tsx";
import { locales, messages } from "./locale.ts";
import { useLocale, useMessages } from "./use-messages.ts";

export function LocaleSwitcher({ path = "" }: { path?: string }) {
  const current = useLocale();
  const t = useMessages();
  return (
    <>
      <button
        type="button"
        className="pill locale-button"
        aria-label={t.language}
        popoverTarget="locale-menu"
      >
        <GlobeIcon />
      </button>
      <nav
        id="locale-menu"
        popover="auto"
        aria-label={t.language}
        className="locale-menu min-w-32 rounded-2xl bg-board p-1 text-ink shadow-lg"
      >
        {locales.map((option) => (
          <a
            key={option}
            href={`/${option}${path}`}
            lang={option}
            aria-current={option === current ? "page" : undefined}
            className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-semibold hover:bg-ink/10 focus-visible:bg-ink/10 aria-[current=page]:bg-ink/10"
          >
            {messages[option].flag} {messages[option].languageName}
          </a>
        ))}
      </nav>
    </>
  );
}

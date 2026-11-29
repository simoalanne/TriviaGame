import { DemoBoard } from "../board/board.tsx";
import { useLocale, useMessages } from "../i18n/use-messages.ts";
import { appName, Footer, Header } from "./document.tsx";

export function Landing({
  error,
  name = "",
  code = "",
  invite,
}: {
  error?: string;
  name?: string;
  code?: string;
  invite?: string;
}) {
  const t = useMessages();
  const locale = useLocale();
  const message = error
    ? (t.joinErrors[error as keyof typeof t.joinErrors] ?? t.somethingWrong)
    : null;
  return (
    <div className="shell">
      <Header path={invite && `/g/${invite}`} />
      <main className="grid flex-1 grid-cols-1 content-start items-center gap-6 pt-[2vh] [grid-template-areas:'title''play''demo''rules'] md:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] md:content-center md:gap-x-12 md:pt-[3vh] md:[grid-template-areas:'title_play''demo_play''rules_play']">
        <div className="[grid-area:title]">
          <h1 className="font-display text-[clamp(48px,8vw,96px)] leading-[0.9] font-extrabold tracking-[-0.04em]">
            {invite ? `${t.join} ${invite}` : appName}
          </h1>
          <p className="mt-3 text-[17px] text-muted">{t.description}</p>
        </div>
        <form method="post" className="panel [grid-area:play]">
          <label className="grid gap-1.5">
            <span className="text-xs font-semibold text-ink/60">{t.yourName}</span>
            <input
              className="input"
              name="name"
              defaultValue={name}
              maxLength={20}
              autoComplete="name"
              placeholder={t.name}
              required
            />
          </label>
          {invite ? (
            <>
              <input type="hidden" name="code" value={invite} />
              <input type="hidden" name="invite" value="1" />
              <button className="btn bg-ink text-board" formAction={`/${locale}/play/join`}>
                {t.joinGame}
              </button>
            </>
          ) : (
            <>
              <button className="btn bg-ink text-board" formAction={`/${locale}/play/new`}>
                {t.hostGame}
              </button>
              <div className="flex items-center gap-2.5 text-xs font-semibold text-ink/40 before:h-px before:flex-1 before:bg-ink/15 after:h-px after:flex-1 after:bg-ink/15">
                {t.orJoin}
              </div>
              <div className="flex gap-2">
                <input
                  className="input min-w-0 flex-1 tracking-[0.18em] uppercase"
                  name="code"
                  defaultValue={code}
                  maxLength={6}
                  placeholder={t.code}
                  aria-label={t.gameCode}
                />
                <button className="btn bg-ink text-board" formAction={`/${locale}/play/join`}>
                  {t.join}
                </button>
              </div>
            </>
          )}
          {message && <p className="text-sm font-semibold text-wrong">{message}</p>}
        </form>
        <div className="w-full max-w-140 justify-self-center [grid-area:demo] md:justify-self-start">
          <DemoBoard />
        </div>
        <div className="flex flex-wrap gap-4.5 [grid-area:rules]">
          <Rule chip="+1" className="bg-right text-white">
            {t.ruleRight}
          </Rule>
          <Rule chip="0" className="bg-wrong text-white">
            {t.ruleWrong}
          </Rule>
          <Rule chip={t.bank} className="bg-board text-ink">
            {t.ruleBank}
          </Rule>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function Rule({
  chip,
  className,
  children,
}: {
  chip: string;
  className: string;
  children: string;
}) {
  return (
    <span className="flex items-center gap-2.5 text-[13px] text-muted">
      <span
        className={`grid h-7.5 min-w-11.5 place-items-center rounded-[10px] px-2.5 font-display text-sm font-extrabold ${className}`}
      >
        {chip}
      </span>
      {children}
    </span>
  );
}

export function NotFound() {
  const t = useMessages();
  return (
    <div className="shell">
      <Header />
      <main className="grid flex-1 place-content-center gap-4 text-center">
        <h1 className="font-display text-4xl font-extrabold">{t.noGameHere}</h1>
        <p className="text-muted">{t.noGameReason}</p>
        <a href={`/${useLocale()}`} className="btn justify-self-center bg-board text-ink">
          {t.startOver}
        </a>
      </main>
    </div>
  );
}

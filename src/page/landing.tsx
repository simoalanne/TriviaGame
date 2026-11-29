import { DemoBoard } from "../board/board.tsx";
import { Footer, Header } from "./document.tsx";

const errors: Record<string, string> = {
  NAME: "Add your name first.",
  CODE: "Game codes are 6 letters and digits, like K7QX2M.",
  NAME_TAKEN: "Someone in that game already has that name.",
  GAME_FULL: "That game already has 4 players.",
  GAME_FINISHED: "That game has finished.",
  GAME_NOT_FOUND: "There's no game with that code.",
};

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
  const message = error ? (errors[error] ?? "Something went wrong. Try again.") : null;
  return (
    <div className="shell">
      <Header />
      <main className="grid flex-1 grid-cols-1 content-start items-center gap-6 pt-[2vh] [grid-template-areas:'title''play''demo''rules'] md:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] md:content-center md:gap-x-12 md:pt-[3vh] md:[grid-template-areas:'title_play''demo_play''rules_play']">
        <div className="[grid-area:title]">
          <h1 className="font-display text-[clamp(48px,8vw,96px)] leading-[0.9] font-extrabold tracking-[-0.04em]">
            {invite ? `Join ${invite}` : "Ringside"}
          </h1>
          <p className="mt-3 text-[17px] text-muted">
            Trivia around one board, for 2 to 4 players.
          </p>
        </div>
        <form method="post" className="panel [grid-area:play]">
          <label className="grid gap-1.5">
            <span className="text-xs font-semibold text-ink/60">Your name</span>
            <input
              className="input"
              name="name"
              defaultValue={name}
              maxLength={20}
              autoComplete="name"
              placeholder="Name"
              required
            />
          </label>
          {invite ? (
            <>
              <input type="hidden" name="code" value={invite} />
              <input type="hidden" name="invite" value="1" />
              <button className="btn bg-ink text-board" formAction="/play/join">
                Join game
              </button>
            </>
          ) : (
            <>
              <button className="btn bg-ink text-board" formAction="/play/new">
                Host a game
              </button>
              <div className="flex items-center gap-2.5 text-xs font-semibold text-ink/40 before:h-px before:flex-1 before:bg-ink/15 after:h-px after:flex-1 after:bg-ink/15">
                or join one
              </div>
              <div className="flex gap-2">
                <input
                  className="input min-w-0 flex-1 tracking-[0.18em] uppercase"
                  name="code"
                  defaultValue={code}
                  maxLength={6}
                  placeholder="Code"
                  aria-label="Game code"
                />
                <button className="btn bg-ink text-board" formAction="/play/join">
                  Join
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
            right answer
          </Rule>
          <Rule chip="0" className="bg-wrong text-white">
            wrong wipes the round
          </Rule>
          <Rule chip="Bank" className="bg-board text-ink">
            keep it, sit out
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
  return (
    <div className="shell">
      <Header />
      <main className="grid flex-1 place-content-center gap-4 text-center">
        <h1 className="font-display text-4xl font-extrabold">No game here</h1>
        <p className="text-muted">The game ended or the code is wrong.</p>
        <a href="/" className="btn justify-self-center bg-board text-ink">
          Start over
        </a>
      </main>
    </div>
  );
}

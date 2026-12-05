import { isDefinedError } from "@rest-rpc/core";
import {
  QueryClient,
  QueryClientProvider,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type FormEvent,
} from "react";

import { Board, initial, seatColor, Token } from "../board/board.tsx";
import type { DeckOptions, GameView } from "../game/rules.ts";
import type { Messages } from "../i18n/locale.ts";
import { useLocale, useMessages } from "../i18n/use-messages.ts";
import { client, queries } from "./api.ts";
import { Footer, Header } from "./document.tsx";
import {
  ArrowIcon,
  CardIcon,
  CheckIcon,
  CopyIcon,
  CrownIcon,
  FlagIcon,
  LeaveIcon,
  PauseIcon,
  PlayIcon,
  SettingsIcon,
} from "./icons.tsx";
import { Settings } from "./settings.tsx";

type Snapshot = { game: GameView | null; now: number; version: number };
type Patch = { id: number; apply: (game: GameView) => GameView; until: number };

let patchIds = 0;
export type GameProps = { code: string; me: string; options: DeckOptions; snapshot: Snapshot };

const cls = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

function describe(error: unknown, t: Messages) {
  if (isDefinedError(error, client.games) && error.code === "ACTION_REJECTED") {
    return t.rejections[error.data.reason as keyof Messages["rejections"]] ?? t.moveNotAllowed;
  }
  return t.unreachable;
}

export function GameRoot(props: GameProps) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <GameApp {...props} />
    </QueryClientProvider>
  );
}

function useStream(code: string, onSnapshot: (snapshot: Snapshot) => void) {
  const receive = useEffectEvent(onSnapshot);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      while (!controller.signal.aborted) {
        try {
          const { body } = await client.games.events({
            params: { code },
            fetchOptions: { signal: controller.signal },
          });
          for await (const event of body) receive(event.data);
        } catch (error) {
          if (controller.signal.aborted) return;
          if (
            isDefinedError(error, client.games.events) &&
            (error.code === "NOT_IN_GAME" || error.code === "GAME_NOT_FOUND")
          ) {
            location.assign("/");
            return;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    })();
    return () => controller.abort();
  }, [code]);
}

function popsBetween(before: GameView | null, after: GameView | null) {
  if (!after?.card || !before?.card || before.roundNumber !== after.roundNumber) return null;
  const pops: Record<number, string> = {};
  after.card.tokens.forEach((token, index) => {
    if (before.card?.tokens[index]?.result || !token.result || !token.by) return;
    const lost = before.players.find((p) => p.id === token.by)?.points ?? 0;
    pops[index] = token.result === "right" ? "+1" : lost ? `−${lost}` : "";
  });
  return Object.keys(pops).length ? pops : null;
}

function useFleeting<T>(ms: number) {
  const [value, setValue] = useState<{ value: T; at: number } | null>(null);
  useEffect(() => {
    if (!value) return;
    const timer = setTimeout(() => setValue(null), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return [value?.value ?? null, (next: T) => setValue({ value: next, at: Date.now() })] as const;
}

function useTimerRing(game: GameView | null, offset: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const el = ref.current;
      if (el && game) {
        const between = game.phase === "roundOver";
        const total = (between ? game.revealSeconds : game.turnSeconds) * 1000;
        const live = (game.phase === "playing" || between) && total > 0 && game.deadline !== null;
        const turnSeat = game.players.find((p) => p.id === game.turn)?.seat;
        const remaining = game.pausedLeft ?? (game.deadline ?? 0) - (Date.now() + offset);
        const left = live
          ? Math.min(1, Math.max(0, remaining / total))
          : game.phase === "lobby"
            ? 1
            : 0;
        el.style.setProperty("--left", String(left));
        el.style.setProperty(
          "--ring",
          !live
            ? "rgb(37 48 45 / 15%)"
            : between
              ? "var(--color-missed)"
              : left < 0.25
                ? "var(--color-wrong)"
                : turnSeat === undefined
                  ? "var(--color-ink)"
                  : seatColor(turnSeat),
        );
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [game, offset]);
  return ref;
}

function GameApp({ code, me, options, snapshot }: GameProps) {
  const t = useMessages();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const key = ["game", code];
  const server =
    useQuery({ queryKey: key, queryFn: skipToken, initialData: snapshot, staleTime: Infinity })
      .data ?? snapshot;
  const [patches, setPatches] = useState<Patch[]>([]);
  const game = server.game && patches.reduce((g, patch) => patch.apply(g), server.game);
  const [offset, setOffset] = useState(0);
  const [toast, show] = useFleeting<string>(1800);
  const [pops, setPops] = useFleeting<Record<number, string>>(1000);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useStream(code, (next) => {
    const popped = popsBetween(server.game, next.game);
    if (popped) setPops(popped);
    setOffset(next.now - Date.now());
    queryClient.setQueryData(key, next);
    setPatches((current) => current.filter((patch) => patch.until > next.version));
    if (!next.game) location.assign("/");
  });
  const timerRef = useTimerRing(game, offset);

  useEffect(() => {
    if (!confirmLeave) return;
    const timer = setTimeout(() => setConfirmLeave(false), 2500);
    return () => clearTimeout(timer);
  }, [confirmLeave]);

  const onError = (error: unknown) => show(describe(error, t));
  const optimistic = (apply: (game: GameView) => GameView) => {
    const id = (patchIds += 1);
    setPatches((current) => [...current, { id, apply, until: Number.MAX_SAFE_INTEGER }]);
    return id;
  };
  const settle = (id: number, version?: number) => {
    const seen = queryClient.getQueryData<Snapshot>(key)?.version ?? -1;
    setPatches((current) =>
      current.flatMap((patch) =>
        patch.id !== id
          ? [patch]
          : version === undefined || version <= seen
            ? []
            : [{ ...patch, until: version }],
      ),
    );
  };
  const rollback = (error: unknown, id: number | undefined) => {
    if (id !== undefined) settle(id);
    onError(error);
  };
  const setMine = (change: Partial<GameView["players"][number]>) => (g: GameView) => ({
    ...g,
    players: g.players.map((p) => (p.id === me ? { ...p, ...change } : p)),
  });
  const params = { code };
  const ready = useMutation({
    ...queries.games.ready.mutationOptions(),
    onMutate: ({ body }) => optimistic(setMine({ ready: body.ready })),
    onSuccess: ({ body }, _, id) => settle(id, body.version),
    onError: (error, _, id) => rollback(error, id),
  });
  const settings = useMutation({
    ...queries.games.settings.mutationOptions(),
    onMutate: ({ body }) => optimistic((g) => ({ ...g, ...body })),
    onSuccess: ({ body }, _, id) => settle(id, body.version),
    onError: (error, _, id) => rollback(error, id),
  });
  const deck = useMutation({
    ...queries.games.deck.mutationOptions(),
    onMutate: ({ body }) => optimistic((g) => ({ ...g, deck: body })),
    onSuccess: ({ body }, _, id) => settle(id, body.version),
    onError: (error, _, id) => rollback(error, id),
  });
  const open = useMutation({
    ...queries.games.open.mutationOptions(),
    onMutate: ({ body }) => optimistic((g) => ({ ...g, opened: body.index })),
    onSuccess: ({ body }, _, id) => settle(id, body.version),
    onError: (error, _, id) => rollback(error, id),
  });
  const pause = useMutation({
    ...queries.games.pause.mutationOptions(),
    onMutate: ({ body }) =>
      optimistic((g) => {
        const now = Date.now() + offset;
        if (body.paused && g.deadline !== null && g.pausedLeft === null) {
          return { ...g, pausedLeft: Math.max(0, g.deadline - now) };
        }
        if (!body.paused && g.pausedLeft !== null) {
          return { ...g, deadline: now + g.pausedLeft, pausedLeft: null };
        }
        return g;
      }),
    onSuccess: ({ body }, _, id) => settle(id, body.version),
    onError: (error, _, id) => rollback(error, id),
  });
  const start = useMutation(queries.games.start.mutationOptions({ onError }));
  const answer = useMutation(queries.games.answer.mutationOptions({ onError }));
  const bank = useMutation(queries.games.bank.mutationOptions({ onError }));

  if (!game) return null;

  const meP = game.players.find((p) => p.id === me);
  const turnPlayer = game.players.find((p) => p.id === game.turn) ?? null;
  const lobby = game.phase === "lobby";
  const playing = game.phase === "playing";
  const paused = game.pausedLeft !== null;
  const finished = game.phase === "finished";
  const myTurn = playing && game.turn === me && !paused;
  const armed = myTurn && game.opened !== null;
  const allReady = game.players.every((p) => p.ready);
  const host = game.players.find((p) => p.host);
  const { card } = game;

  const copyInvite = () => {
    navigator.clipboard.writeText(`${location.origin}/g/${code}`).then(
      () => show(t.inviteCopied),
      () => show(`${t.inviteLink}: ${location.origin}/g/${code}`),
    );
  };

  const submit = (given: string) => {
    if (game.opened === null || !given.trim()) return;
    answer.mutate({ params, body: { index: game.opened, answer: given } });
  };

  const onText = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const given = new FormData(event.currentTarget).get("answer");
    if (typeof given === "string") submit(given);
  };

  const settingsSheet = (className: string, trigger: ReactNode) => (
    <Settings
      game={game}
      options={options}
      readOnly={!lobby || !meP?.host}
      note={!meP?.host ? t.settingsHostOnly : lobby ? t.settingsBeforeGame : t.settingsLocked}
      className={className}
      onSettings={(body) => settings.mutate({ params, body })}
      onDeck={(body) => deck.mutate({ params, body })}
    >
      {trigger}
    </Settings>
  );

  const rounds = Math.min(game.deck.rounds ?? game.matching, game.matching);
  const status = !lobby && (
    <div className="status">
      {settingsSheet("pill", <SettingsIcon />)}
      <span className="pill tabular-nums" title={t.rounds}>
        <CardIcon />
        {game.roundNumber}/{rounds}
      </span>
      {game.targetScore > 0 && (
        <span className="pill tabular-nums" title={t.targetScore}>
          <FlagIcon />
          {game.targetScore}
        </span>
      )}
    </div>
  );

  const lobbyCentre = meP && (
    <>
      {settingsSheet("pill h-11 px-3.5", <SettingsIcon />)}
      <button
        type="button"
        className="toggle"
        aria-pressed={meP.ready}
        onClick={() => ready.mutate({ params, body: { ready: !meP.ready } })}
      >
        <span className="box">
          <CheckIcon />
        </span>
        {t.ready}
      </button>
      {meP.host ? (
        game.matching ? (
          <button
            type="button"
            className="btn bg-token text-token-ink"
            disabled={!allReady || start.isPending}
            onClick={() => start.mutate({ params })}
          >
            {t.start}
          </button>
        ) : (
          <p className="hint">{t.noCards}</p>
        )
      ) : (
        allReady &&
        host && (
          <p className="hint">
            {host.name} {t.startsTheGame}
          </p>
        )
      )}
      {!allReady && <p className="hint">{t.waitingForReady}</p>}
    </>
  );

  const best = Math.max(...game.players.map((p) => p.total));
  const winners = game.players.filter((p) => p.total === best);

  const finishedCentre = (
    <>
      <p className="eyebrow">{winners.length > 1 ? t.tie : t.winner}</p>
      <p className="flex flex-wrap justify-center gap-1.5">
        {winners.map((p) => (
          <span
            key={p.id}
            className="pawn"
            style={{ "--seat": seatColor(p.seat) } as CSSProperties}
          >
            {initial(p.name)}
          </span>
        ))}
      </p>
      <p className="score">{best}</p>
      <form method="post" action={`/${locale}/play/leave`} className="mt-2">
        <button className="btn bg-ink text-board">{t.backToStart}</button>
      </form>
    </>
  );

  const pausedCentre = meP?.host ? (
    <button
      type="button"
      className="glyph"
      aria-label={t.resumeTimer}
      onClick={() => pause.mutate({ params, body: { paused: false } })}
    >
      <PlayIcon />
    </button>
  ) : (
    <>
      <span className="glyph">
        <PauseIcon />
      </span>
      {host && (
        <p className="hint">
          {host.name} {t.pausedTheGame}
        </p>
      )}
    </>
  );

  const staged = playing && game.opened !== null ? card?.tokens[game.opened]?.media : null;
  const credits = [
    ...new Map(
      card?.tokens.flatMap((token) =>
        token.media?.credit ? [[token.media.credit.sourceUrl, token.media.credit] as const] : [],
      ),
    ).values(),
  ];

  const cardCentre = card && (
    <>
      {staged?.kind === "IMAGE" && <img className="stage" src={staged.url} alt="" />}
      {staged?.kind === "AUDIO" && (
        // oxlint-disable-next-line jsx-a11y/media-has-caption
        <audio className="stage" key={staged.url} src={staged.url} controls autoPlay={myTurn} />
      )}
      <p className="prompt">{card.prompt}</p>
      {card.choices && (
        <div className="flex max-w-full flex-wrap justify-center gap-[5px]">
          {card.choices.map(({ choice, used }) => (
            <button
              key={choice}
              type="button"
              className={cls("choice", used && "used")}
              disabled={!armed || used}
              onClick={() => submit(choice)}
            >
              {choice}
            </button>
          ))}
        </div>
      )}
      {armed && !card.choices && (
        <>
          <p className="-mt-1 hidden text-[13px] leading-tight font-semibold text-ink/70 max-[720px]:block">
            {card.tokens[game.opened ?? 0]?.text}
          </p>
          <form className="flex w-full gap-1.5" onSubmit={onText} key={game.opened}>
            <input
              name="answer"
              size={1}
              enterKeyHint="send"
              className="min-w-0 flex-1 rounded-full border-[1.5px] border-ink bg-[#fffaf0] px-3 py-2 text-[15px] font-semibold text-ink focus:outline-2 focus:outline-offset-1 focus:outline-token"
              autoComplete="off"
              aria-label={t.answer}
              maxLength={60}
              ref={(input) => input?.focus()}
            />
            <button
              className="grid place-items-center rounded-full bg-ink px-3 text-board max-[720px]:hidden"
              aria-label={t.answer}
            >
              <ArrowIcon />
            </button>
          </form>
        </>
      )}
    </>
  );

  const centre = lobby
    ? lobbyCentre
    : finished
      ? finishedCentre
      : paused
        ? pausedCentre
        : cardCentre;

  const placeholders = Array.from({ length: 6 }, () => ({
    text: "",
    media: null,
    answer: null,
    result: null,
    by: null,
  }));

  const timer = (
    <>
      <div
        ref={timerRef}
        className={cls("timer", paused && "paused")}
        style={{ "--left": lobby ? 1 : 0, "--ring": "rgb(37 48 45 / 15%)" } as CSSProperties}
      />
      {playing && turnPlayer && (
        <span
          className="pawn turn-pawn"
          style={{ "--seat": seatColor(turnPlayer.seat) } as CSSProperties}
        >
          {initial(turnPlayer.name)}
        </span>
      )}
      {meP?.host && playing && !paused && game.turnSeconds > 0 && (
        <button
          type="button"
          className="pause"
          aria-label={t.pauseTimer}
          onClick={() => pause.mutate({ params, body: { paused: true } })}
        >
          <PauseIcon />
        </button>
      )}
    </>
  );

  return (
    <div className="shell">
      <Header start={status} className="game-header">
        <button
          type="button"
          className="pill code-pill tracking-[0.14em]"
          onClick={copyInvite}
          aria-label={t.copyInvite}
        >
          {code}
          <CopyIcon />
        </button>
        <form method="post" action={`/${locale}/play/leave`}>
          <button
            className={cls("pill leave", confirmLeave && "confirm")}
            aria-label={t.leaveGame}
            onClick={(event) => {
              if (confirmLeave) return;
              event.preventDefault();
              setConfirmLeave(true);
            }}
          >
            <LeaveIcon />
            <span className="label">{t.leave}</span>
          </button>
        </form>
      </Header>

      <main className="grid flex-1 content-start gap-2.5">
        <div className="flex [scrollbar-width:none] gap-2 overflow-x-auto px-0.5 pt-1 pb-1.5 min-[721px]:justify-center">
          {game.players.map((p) => (
            <div
              key={p.id}
              className={cls(
                "seat",
                playing && p.id === game.turn && "turn",
                playing && p.out && "out",
              )}
              style={{ "--seat": seatColor(p.seat) } as CSSProperties}
            >
              <span className="pawn">
                {initial(p.name)}
                {p.host && (
                  <span className="host" title={t.host}>
                    <CrownIcon />
                  </span>
                )}
                {lobby && p.ready && (
                  <span className="ready">
                    <CheckIcon size={9} />
                  </span>
                )}
              </span>
              <span className="grid gap-[3px]">
                <span className="flex items-baseline gap-2 text-sm leading-none font-semibold">
                  {p.name}
                  {!lobby && <span className="font-medium text-muted tabular-nums">{p.total}</span>}
                </span>
                <span className="flex h-1.5 gap-[3px]">
                  {Array.from({ length: p.points }, (_, i) => (
                    <i key={i} className="size-1.5 rounded-full bg-(--seat)" />
                  ))}
                </span>
              </span>
            </div>
          ))}
        </div>

        <div className="grid place-items-center">
          <Board
            key={lobby ? "lobby" : game.roundNumber}
            className={cls(
              "play",
              lobby ? "lobby" : "dealt",
              myTurn && "myturn",
              armed && "armed",
              playing && !myTurn && "idle",
              paused && "paused",
              finished && "finished",
            )}
            centre={centre}
            timer={timer}
          >
            {lobby &&
              placeholders.map((token, index) => (
                <Token key={index} token={token} index={index} count={6} disabled />
              ))}
            {!lobby &&
              card?.tokens.map((token, index) => {
                const isOpen = playing && game.opened === index;
                const by = isOpen ? turnPlayer : game.players.find((p) => p.id === token.by);
                return (
                  <Token
                    key={index}
                    token={token}
                    index={index}
                    count={card.tokens.length}
                    by={by}
                    open={isOpen}
                    pop={pops?.[index]}
                    disabled={!myTurn || token.result !== null}
                    onClick={() => {
                      open.mutate({ params, body: { index: isOpen ? null : index } });
                      if (!isOpen && matchMedia("(max-width: 720px)").matches) {
                        document
                          .querySelector(".centre")
                          ?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }
                    }}
                  />
                );
              })}
          </Board>
        </div>

        <div className="flex min-h-11 flex-wrap items-center justify-center gap-2.5">
          {myTurn && meP && (
            <button
              type="button"
              className="btn bg-board text-ink shadow-[0_3px_0_var(--color-board-edge)]"
              disabled={bank.isPending}
              onClick={() => bank.mutate({ params })}
            >
              {meP.points ? `${t.bank} +${meP.points}` : t.pass}
            </button>
          )}
        </div>

        {credits.length > 0 && (
          <p className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted">
            {credits.map((credit) => (
              <a
                key={credit.sourceUrl}
                href={credit.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:text-text"
              >
                {credit.author} · {credit.license}
              </a>
            ))}
          </p>
        )}
      </main>

      {lobby && <Footer />}
      {toast && <output className="toast">{toast}</output>}
    </div>
  );
}

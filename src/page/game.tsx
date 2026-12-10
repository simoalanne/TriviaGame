import { isDefinedError } from "@better-rest/core";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { Board, initial, playClip, seatColor, stopClip, Token } from "../board/board.tsx";
import type { GameView } from "../game/rules.ts";
import type { Messages } from "../i18n/locale.ts";
import { useLocale, useMessages } from "../i18n/use-messages.ts";
import { client, queries } from "./api.ts";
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
import { Landing } from "./landing.tsx";
import { appName, Footer, Header } from "./layout.tsx";
import { Rules, Settings } from "./settings.tsx";

type Snapshot = { game: GameView | null; me: string; now: number; version: number };
type Patch = { id: number; apply: (game: GameView) => GameView; until: number };

let patchIds = 0;

const cls = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

function describe(error: unknown, t: Messages) {
  if (isDefinedError(error, client.games) && error.code === "ACTION_REJECTED") {
    return t.rejections[error.data.reason as keyof Messages["rejections"]] ?? t.moveNotAllowed;
  }
  return t.unreachable;
}

export function GamePage({ code }: { code: string }) {
  const locale = useLocale();
  const [invite, setInvite] = useState(false);
  if (invite) return <Landing invite={code} />;
  const notSeated = () =>
    client.games.session().then(
      ({ body }) =>
        body && body.code !== code
          ? location.replace(`/${locale}/g/${body.code}`)
          : setInvite(true),
      () => setInvite(true),
    );
  return <GameApp code={code} onNotSeated={notSeated} />;
}

type StreamHandlers = {
  onSnapshot: (snapshot: Snapshot) => void;
  onNotSeated: () => void;
  onNotFound: () => void;
  onFailure: () => void;
};

function useStream(code: string, handlers: StreamHandlers) {
  const receive = useEffectEvent((snapshot: Snapshot) => handlers.onSnapshot(snapshot));
  const notSeated = useEffectEvent(() => handlers.onNotSeated());
  const notFound = useEffectEvent(() => handlers.onNotFound());
  const failed = useEffectEvent(() => handlers.onFailure());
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
          if (isDefinedError(error, client.games.events) && error.code === "NOT_IN_GAME") {
            notSeated();
            return;
          }
          if (isDefinedError(error, client.games.events) && error.code === "GAME_NOT_FOUND") {
            notFound();
            return;
          }
          failed();
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    })();
    return () => controller.abort();
  }, [code]);
}

function flyChip(seat: number, from: Element | null, to: Element | null, lost: boolean, delay = 0) {
  if (!from || !to || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const hand = from.closest(".hand")?.getBoundingClientRect();
  const centre = (element: Element, within?: DOMRect) => {
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const clamped = within ? Math.min(Math.max(x, within.left), within.right) : x;
    return `translate(${clamped}px, ${rect.top + rect.height / 2}px)`;
  };
  const chip = document.createElement("i");
  chip.className = "stake flying";
  chip.style.setProperty("--seat", seatColor(seat));
  document.body.append(chip);
  const flight = chip.animate(
    [{ transform: centre(from, hand) }, { transform: centre(to), opacity: lost ? 0 : 1 }],
    { duration: 450, delay, easing: "cubic-bezier(0.5, 0, 0.3, 1)", fill: "backwards" },
  );
  flight.onfinish = flight.oncancel = () => chip.remove();
}

function moveChips(before: GameView | null, after: GameView | null) {
  if (!after?.card || !before?.card || before.roundNumber !== after.roundNumber) return;
  after.card.tokens.forEach((token, index) => {
    const was = before.players.find((p) => p.id === token.by);
    if (before.card?.tokens[index]?.result || !was) return;
    const pot = document.querySelector(`[data-pot="${was.id}"]`);
    const card = document.querySelector(`[data-token="${index}"]`);
    if (token.result === "right") {
      flyChip(was.seat, card, pot, false);
    } else if (token.result === "wrong") {
      const house = document.querySelector(".prompt-card");
      flyChip(was.seat, card, house, true);
      for (let i = 0; i < was.points; i += 1) flyChip(was.seat, pot, house, true, i * 60);
    }
  });
}

let keyboardUser = false;
const finePointer = () => matchMedia("(pointer: fine)").matches;
const fromKeyboard = () => keyboardUser && finePointer();

const focusCard = (index: number) =>
  document.querySelector<HTMLElement>(`[data-token="${index}"] .front`)?.focus();

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

function announce(before: GameView | null, after: GameView | null, me: string, t: Messages) {
  if (!before || !after) return "";
  const said: string[] = [];
  const dealt = after.card && after.phase === "playing" && after.roundNumber !== before.roundNumber;
  if (dealt || (before.phase === "lobby" && after.card)) {
    said.push(fill(t.announce.card, { prompt: after.card?.prompt ?? "" }));
  } else if (after.card && before.card) {
    after.card.tokens.forEach((token, index) => {
      const was = before.players.find((p) => p.id === token.by);
      if (before.card?.tokens[index]?.result || !was || !token.result) return;
      const values = { name: was.name, answer: token.answer ?? "", chips: was.points };
      if (token.result === "right") said.push(fill(t.announce.right, values));
      if (token.result === "wrong") said.push(fill(t.announce.wrong, values));
      if (token.result === "wrong" && was.points) said.push(fill(t.announce.lost, values));
    });
    for (const p of after.players) {
      const was = before.players.find((b) => b.id === p.id);
      if (was && !was.out && p.out)
        said.push(fill(t.announce.out, { name: p.name, chips: was.points }));
    }
  }
  if (after.phase === "playing" && after.turn === me && before.turn !== me) {
    said.push(t.announce.yourTurn);
  }
  return said.join(" ");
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

function GameApp({ code, onNotSeated }: { code: string; onNotSeated: () => void }) {
  const t = useMessages();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const key = ["game", code];
  const server =
    useQuery<Snapshot>({ queryKey: key, queryFn: skipToken, staleTime: Infinity }).data ?? null;
  const options = useQuery(
    queries.games.options.queryOptions({ select: (response) => response.body }),
  ).data ?? { topics: [], languages: [], kinds: [], media: [], collections: [] };
  const me = server?.me ?? "";
  const [patches, setPatches] = useState<Patch[]>([]);
  const [unreachable, setUnreachable] = useState(false);
  const game = server?.game ? patches.reduce((g, patch) => patch.apply(g), server.game) : null;
  const [offset, setOffset] = useState(0);
  const [toast, show] = useFleeting<string>(1800);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [news, setNews] = useState("");

  useStream(code, {
    onSnapshot: (next) => {
      setUnreachable(false);
      moveChips(server?.game ?? null, next.game);
      const said = announce(server?.game ?? null, next.game, next.me, t);
      if (said) setNews(said);
      setOffset(next.now - Date.now());
      queryClient.setQueryData(key, next);
      setPatches((current) => current.filter((patch) => patch.until > next.version));
      if (!next.game) location.assign(`/${locale}`);
    },
    onNotSeated,
    onNotFound: () => location.replace(`/${locale}?error=GAME_NOT_FOUND`),
    onFailure: () => setUnreachable(true),
  });

  useEffect(() => {
    document.title = `${code} · ${appName}`;
  }, [code]);
  const timerRef = useTimerRing(game, offset);
  const paused = game?.pausedLeft != null;

  useEffect(() => {
    if (paused) stopClip();
  }, [paused]);

  const opened = game?.opened ?? null;
  const mine = game?.phase === "playing" && game.turn === me && game.pausedLeft === null;
  const unanswered = game?.card?.tokens.flatMap((token, i) => (token.result ? [] : [i])) ?? [];
  const current = unanswered.includes(cursor)
    ? cursor
    : (unanswered.find((i) => i > cursor) ?? unanswered[0] ?? 0);
  const resolved = (game?.card?.tokens.length ?? 0) - unanswered.length;

  useEffect(() => {
    if (opened === null) return;
    document
      .querySelector(`[data-token="${opened}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    if (!mine) return;
    const answers = ".choice:not(:disabled), .answer-form input:not(:disabled)";
    if (fromKeyboard()) document.querySelector<HTMLElement>(answers)?.focus();
    else if (finePointer()) {
      document
        .querySelector<HTMLElement>(".answer-form input:not(:disabled)")
        ?.focus({ preventScroll: true });
    }
  }, [opened, mine]);

  useEffect(() => {
    const keys = () => (keyboardUser = true);
    const pointer = () => (keyboardUser = false);
    addEventListener("keydown", keys);
    addEventListener("pointerdown", pointer);
    return () => {
      removeEventListener("keydown", keys);
      removeEventListener("pointerdown", pointer);
    };
  }, []);

  useEffect(() => {
    if (!mine || opened !== null || !fromKeyboard()) return;
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest(".actions")) return;
    focusCard(current);
  }, [mine, opened, resolved, current]);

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
    onMutate: ({ body }) =>
      optimistic((g) =>
        g.phase === "lobby" ? { ...g, ...body } : { ...g, pending: { ...g.pending, ...body } },
      ),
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
  const leave = useMutation(
    queries.games.leave.mutationOptions({ onSettled: () => location.assign(`/${locale}`) }),
  );
  const start = useMutation(queries.games.start.mutationOptions({ onError }));
  const answer = useMutation(queries.games.answer.mutationOptions({ onError }));
  const bank = useMutation(queries.games.bank.mutationOptions({ onError }));

  if (!game) {
    return (
      <div className="shell" aria-busy="true">
        {unreachable && <p className="hint">{t.unreachable}</p>}
      </div>
    );
  }

  const meP = game.players.find((p) => p.id === me);
  const turnPlayer = game.players.find((p) => p.id === game.turn) ?? null;
  const lobby = game.phase === "lobby";
  const playing = game.phase === "playing";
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

  const onHandKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = unanswered.indexOf(current);
    const moves: Record<string, number> = {
      ArrowRight: at + 1,
      ArrowLeft: at - 1,
      Home: 0,
      End: unanswered.length - 1,
    };
    const step = moves[event.key];
    if (step === undefined || !unanswered.length) return;
    event.preventDefault();
    const index = unanswered[(step + unanswered.length) % unanswered.length] ?? current;
    setCursor(index);
    focusCard(index);
  };

  const onActionKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !armed || game.opened === null) return;
    event.preventDefault();
    setCursor(game.opened);
    open.mutate({ params, body: { index: null } });
  };

  const onText = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const given = new FormData(event.currentTarget).get("answer");
    if (typeof given === "string") submit(given);
  };

  const settingsSheet = (className: string, trigger: ReactNode) => (
    <Settings
      game={{ ...game, ...game.pending }}
      options={options}
      readOnly={finished || !meP?.host}
      deckLocked={!lobby}
      note={
        !meP?.host
          ? t.settingsHostOnly
          : lobby
            ? t.settingsBeforeGame
            : finished
              ? t.settingsLocked
              : t.settingsNextCard
      }
      className={className}
      onSettings={(body) => settings.mutate({ params, body })}
      onDeck={(body) => deck.mutate({ params, body })}
    >
      {trigger}
    </Settings>
  );

  const status = !lobby && (
    <div className="status">
      {settingsSheet("pill", <SettingsIcon />)}
      <span className="pill tabular-nums" title={t.rounds}>
        <CardIcon />
        {game.roundNumber}/{game.rounds}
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
      <button
        type="button"
        className="btn mt-2 bg-ink text-board"
        disabled={leave.isPending}
        onClick={() => leave.mutate({ params })}
      >
        {t.backToStart}
      </button>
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

  const cardCentre = card && (
    <>
      <p className="prompt">{card.prompt}</p>
      {meP?.host && playing && game.turnSeconds > 0 && (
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

  const centre = lobby
    ? lobbyCentre
    : finished
      ? finishedCentre
      : paused
        ? pausedCentre
        : cardCentre;

  const placeholders = Array.from({ length: 10 }, () => ({
    text: "",
    media: null,
    answer: null,
    note: null,
    result: null,
    by: null,
  }));

  const seats = (
    <div className="seats">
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
          {!lobby && (
            <span className="pot" data-pot={p.id}>
              {Array.from({ length: Math.min(p.points, 10) }, (_, i) => (
                <i key={i} className="stake" style={{ "--n": i } as CSSProperties} />
              ))}
            </span>
          )}
          <span className="plate">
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
            <span className="name">{p.name}</span>
            {!lobby && <span className="total">{p.total}</span>}
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className="shell game"
      style={{ "--me": meP ? seatColor(meP.seat) : undefined } as CSSProperties}
    >
      <Header path={`/g/${code}`} start={status} className="game-header">
        <Rules className="pill w-[34px] justify-center px-0" />
        <button
          type="button"
          className="pill code-pill tracking-[0.14em]"
          onClick={copyInvite}
          aria-label={t.copyInvite}
        >
          {code}
          <CopyIcon />
        </button>
        <button
          type="button"
          className={cls("pill leave", confirmLeave && "confirm")}
          aria-label={t.leaveGame}
          disabled={leave.isPending}
          onClick={() => (confirmLeave ? leave.mutate({ params }) : setConfirmLeave(true))}
        >
          <LeaveIcon />
          <span className="label">{t.leave}</span>
        </button>
      </Header>

      <main className="grid flex-1 content-start gap-4">
        <Board
          key={lobby ? "lobby" : game.roundNumber}
          ref={timerRef}
          className={cls(
            lobby ? "lobby" : "dealt",
            myTurn && "myturn",
            playing && !myTurn && "idle",
            paused && "paused",
            game.phase === "roundOver" && "between",
            finished && "finished",
          )}
          centre={centre}
          seats={seats}
          onKeyDown={onHandKey}
        >
          {lobby &&
            placeholders.map((token, index) => (
              <Token key={index} token={token} index={index} disabled />
            ))}
          {!lobby &&
            card?.tokens.map((token, index) => {
              const isOpen = playing && game.opened === index;
              const { media } = token;
              const by = isOpen ? turnPlayer : game.players.find((p) => p.id === token.by);
              return (
                <Token
                  key={index}
                  token={token}
                  index={index}
                  by={by}
                  open={isOpen}
                  tabIndex={index === current ? 0 : -1}
                  disabled={!myTurn || token.result !== null}
                  onClick={() => {
                    setCursor(index);
                    stopClip();
                    if (!isOpen && media?.kind === "AUDIO") playClip(media.url);
                    open.mutate({ params, body: { index: isOpen ? null : index } });
                  }}
                />
              );
            })}
        </Board>

        <div className="actions">
          {card?.choices && !lobby && !finished && !paused && (
            <div className="choices">
              {card.choices.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  className="choice"
                  disabled={!armed}
                  onClick={() => submit(choice)}
                  onKeyDown={onActionKey}
                >
                  {choice}
                </button>
              ))}
            </div>
          )}
          {card && !card.choices && !lobby && !finished && !paused && (
            <form className="answer-form" onSubmit={onText} key={game.opened ?? "none"}>
              <input
                name="answer"
                size={1}
                enterKeyHint="send"
                className="input min-w-0 flex-1 rounded-full"
                autoComplete="off"
                aria-label={t.answer}
                maxLength={60}
                disabled={!armed}
                onKeyDown={onActionKey}
              />
              <button
                className="grid place-items-center rounded-full bg-board px-4 text-ink disabled:opacity-40"
                aria-label={t.answer}
                disabled={!armed}
              >
                <ArrowIcon />
              </button>
            </form>
          )}
          {!lobby && !finished && meP && (
            <button
              type="button"
              className="bank"
              disabled={!myTurn || bank.isPending}
              onClick={() => bank.mutate({ params })}
            >
              <span>
                <small>{meP.points ? t.bank : t.pass}</small>
                {meP.points > 0 && <b>{meP.points}</b>}
              </span>
            </button>
          )}
        </div>
      </main>

      {lobby && <Footer />}
      {toast && <output className="toast">{toast}</output>}
      <p className="sr-only" aria-live="polite">
        {news}
      </p>
    </div>
  );
}

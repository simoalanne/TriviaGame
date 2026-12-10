import { useMutation } from "@tanstack/react-query";

import type { Deck, Settings } from "../../../shared/game/settings.ts";
import type { GameView } from "../../../shared/game/view.ts";
import { queries } from "../../api.ts";
import { useLocale } from "../../messages.ts";
import type { GameSync } from "./sync.ts";

export function useGameActions(
  code: string,
  { me, offset, optimistic, settle }: GameSync,
  onError: (error: unknown) => void,
) {
  const locale = useLocale();
  const params = { code };
  const rollback = (error: unknown, id: number | undefined) => {
    if (id !== undefined) settle(id);
    onError(error);
  };
  const setMine = (change: Partial<GameView["players"][number]>) => (g: GameView) => ({
    ...g,
    players: g.players.map((p) => (p.id === me ? { ...p, ...change } : p)),
  });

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

  return {
    setReady: (body: boolean) => ready.mutate({ params, body: { ready: body } }),
    changeSettings: (body: Partial<Settings>) => settings.mutate({ params, body }),
    changeDeck: (body: Deck) => deck.mutate({ params, body }),
    open: (index: number | null) => open.mutate({ params, body: { index } }),
    pause: (paused: boolean) => pause.mutate({ params, body: { paused } }),
    start: () => start.mutate({ params }),
    answer: (index: number, given: string) =>
      answer.mutate({ params, body: { index, answer: given } }),
    bank: () => bank.mutate({ params }),
    leave: () => leave.mutate({ params }),
    starting: start.isPending,
    banking: bank.isPending,
    leaving: leave.isPending,
  };
}

export type GameActions = ReturnType<typeof useGameActions>;

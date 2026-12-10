import { useMutation } from "@tanstack/react-query";

import { Rejected } from "../../../shared/game/rejections.ts";
import {
  open as openToken,
  pause as pauseClock,
  setDeck,
  setReady,
  setSettings,
} from "../../../shared/game/rules.ts";
import type { Deck, Settings } from "../../../shared/game/settings.ts";
import type { GameView } from "../../../shared/game/view.ts";
import { queries } from "../../api.ts";
import { useLocale } from "../../messages.ts";
import type { GameSync } from "./sync.ts";

export function useGameActions(
  code: string,
  { me, offset, addPatch, settle }: GameSync,
  onError: (error: unknown) => void,
) {
  const locale = useLocale();
  const params = { code };
  const optimistic = <B>(move: (body: B) => (game: GameView) => GameView) => ({
    onMutate: ({ body }: { body: B }) => {
      const apply = move(body);
      return addPatch((game) => {
        try {
          return apply(game);
        } catch (error) {
          if (error instanceof Rejected) return game;
          throw error;
        }
      });
    },
    onSuccess: ({ body }: { body: { version: number } }, _: unknown, id: number | undefined) =>
      id !== undefined && settle(id, body.version),
    onError: (error: unknown, _: unknown, id: number | undefined) => {
      if (id !== undefined) settle(id);
      onError(error);
    },
  });

  const ready = useMutation({
    ...queries.games.ready.mutationOptions(),
    ...optimistic((body: { ready: boolean }) => (g) => setReady(g, me, body.ready)),
  });
  const settings = useMutation({
    ...queries.games.settings.mutationOptions(),
    ...optimistic((body: Partial<Settings>) => (g) => setSettings(g, me, body)),
  });
  const deck = useMutation({
    ...queries.games.deck.mutationOptions(),
    ...optimistic(
      (body: Deck) => (g) => setDeck(g, me, body, g.phase === "lobby" ? g.matching : 0),
    ),
  });
  const open = useMutation({
    ...queries.games.open.mutationOptions(),
    ...optimistic((body: { index: number | null }) => (g) => openToken(g, me, body.index)),
  });
  const pause = useMutation({
    ...queries.games.pause.mutationOptions(),
    ...optimistic((body: { paused: boolean }) => {
      const now = Date.now() + offset;
      return (g) => pauseClock(g, me, body.paused, now);
    }),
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

import { isDefinedError } from "@better-rest/core";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";

import type { GameView } from "../../../shared/game/view.ts";
import { client } from "../../api.ts";
import { useLocale } from "../../messages.ts";

type Snapshot = { game: GameView | null; me: string; now: number; version: number };
type Patch = { id: number; apply: (game: GameView) => GameView; until: number };

let patchIds = 0;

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
          for await (const event of body) {
            receive(event.data);
            if (!event.data.game) return;
          }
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

type SyncHandlers = {
  onChange: (before: GameView | null, after: GameView | null, me: string) => void;
  onNotSeated: () => void;
};

export function useGameSync(code: string, { onChange, onNotSeated }: SyncHandlers) {
  const locale = useLocale();
  const queryClient = useQueryClient();
  const key = ["game", code];
  const server =
    useQuery<Snapshot>({ queryKey: key, queryFn: skipToken, staleTime: Infinity }).data ?? null;
  const [patches, setPatches] = useState<Patch[]>([]);
  const [unreachable, setUnreachable] = useState(false);
  const [offset, setOffset] = useState(0);

  useStream(code, {
    onSnapshot: (next) => {
      setUnreachable(false);
      onChange(server?.game ?? null, next.game, next.me);
      setOffset(next.now - Date.now());
      queryClient.setQueryData(key, next);
      setPatches((current) => current.filter((patch) => patch.until > next.version));
      if (!next.game) location.assign(`/${locale}`);
    },
    onNotSeated,
    onNotFound: () => location.replace(`/${locale}?error=GAME_NOT_FOUND`),
    onFailure: () => setUnreachable(true),
  });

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

  return {
    game: server?.game ? patches.reduce((g, patch) => patch.apply(g), server.game) : null,
    me: server?.me ?? "",
    offset,
    unreachable,
    optimistic,
    settle,
  };
}

export type GameSync = ReturnType<typeof useGameSync>;

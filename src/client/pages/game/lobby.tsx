import type { GameView } from "../../../shared/game/view.ts";
import { CheckIcon, SettingsIcon } from "../../components/icons.tsx";
import { useMessages } from "../../messages.ts";
import type { GameActions } from "./actions.ts";
import { SettingsButton } from "./settings.tsx";

type Player = GameView["players"][number];

export function LobbyControls({
  game,
  me,
  actions,
}: {
  game: GameView;
  me: Player;
  actions: GameActions;
}) {
  const t = useMessages();
  const allReady = game.players.every((p) => p.ready);
  const host = game.players.find((p) => p.host);
  return (
    <>
      <SettingsButton game={game} isHost={me.host} actions={actions} className="pill h-11 px-3.5">
        <SettingsIcon />
      </SettingsButton>
      <button
        type="button"
        className="toggle"
        aria-pressed={me.ready}
        onClick={() => actions.setReady(!me.ready)}
      >
        <span className="box">
          <CheckIcon />
        </span>
        {t.ready}
      </button>
      {me.host ? (
        game.matching ? (
          <button
            type="button"
            className="btn bg-token text-token-ink"
            disabled={!allReady || actions.starting}
            onClick={actions.start}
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
}

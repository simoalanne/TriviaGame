import type { Lobby } from "../../../shared/game/state.ts";
import { standings, type Standing } from "../../../shared/game/view.ts";
import { CheckIcon, SettingsIcon } from "../../components/icons.tsx";
import { useMessages } from "../../messages.ts";
import type { GameActions } from "./actions.ts";
import { SettingsButton } from "./settings.tsx";

export function LobbyControls({
  game,
  me,
  actions,
}: {
  game: Lobby;
  me: Standing;
  actions: GameActions;
}) {
  const t = useMessages();
  const seated = standings(game);
  const allReady = seated.every((p) => p.ready);
  const host = seated.find((p) => p.host);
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

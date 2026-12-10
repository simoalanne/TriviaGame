import { useEffect, useRef } from "react";

import { nextDeadline } from "../../../shared/game/transitions.ts";
import { standings, type GameView } from "../../../shared/game/view.ts";
import { seatColor } from "../../components/seat.ts";

function flyChip(seat: number, from: Element | null, to: Element | null, lost: boolean, delay = 0) {
  if (!from || !to || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const hand = from.closest("[data-hand]")?.getBoundingClientRect();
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

export function moveChips(before: GameView | null, after: GameView | null) {
  if (before?.phase === "lobby" || after?.phase === "lobby" || !before || !after) return;
  if (before.roundNumber !== after.roundNumber) return;
  const was = standings(before);
  after.round.tokens.forEach((token, index) => {
    const { outcome } = token;
    if (!outcome || outcome.result === "missed" || before.round.tokens[index]?.outcome) return;
    const by = was.find((p) => p.id === outcome.by);
    if (!by) return;
    const pot = document.querySelector(`[data-pot="${by.id}"]`);
    const card = document.querySelector(`[data-token="${index}"]`);
    if (outcome.result === "right") {
      flyChip(by.seat, card, pot, false);
    } else {
      const house = document.querySelector("[data-prompt-card]");
      flyChip(by.seat, card, house, true);
      for (let i = 0; i < by.points; i += 1) flyChip(by.seat, pot, house, true, i * 60);
    }
  });
}

export function useTimerRing(game: GameView | null, offset: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const el = ref.current;
      if (el && game) {
        const between = game.phase === "roundOver";
        const playing = game.phase === "playing";
        const total = (between ? game.settings.revealSeconds : game.settings.turnSeconds) * 1000;
        const clock = playing ? game.clock : null;
        const live = (between || (playing && clock !== null)) && total > 0;
        const turnSeat = playing ? game.players.find((p) => p.id === game.turn)?.seat : undefined;
        const remaining =
          clock && "pausedLeft" in clock
            ? clock.pausedLeft
            : (nextDeadline(game) ?? 0) - (Date.now() + offset);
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

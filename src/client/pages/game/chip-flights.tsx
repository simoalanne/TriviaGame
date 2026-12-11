import type { CSSProperties } from "react";

import { standings, type GameView } from "../../../shared/game/view.ts";
import { seatColor } from "../../components/pawn.tsx";
import { Stake } from "./stake.tsx";
import type { Anchors } from "./use-anchors.ts";

import styles from "./chip-flights.module.css";

type Point = { x: number; y: number };

export type Flight = {
  id: number;
  seat: number;
  from: Point;
  to: Point;
  lost: boolean;
  delay: number;
};

let flightIds = 0;

function centre(element: HTMLElement, within?: HTMLElement): Point {
  const rect = element.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const bounds = within?.getBoundingClientRect();
  return {
    x: bounds ? Math.min(Math.max(x, bounds.left), bounds.right) : x,
    y: rect.top + rect.height / 2,
  };
}

export function plotFlights(before: GameView | null, after: GameView | null, anchors: Anchors) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return [];
  if (before?.phase === "lobby" || after?.phase === "lobby" || !before || !after) return [];
  if (before.roundNumber !== after.roundNumber) return [];
  const was = standings(before);
  const hand = anchors.get("hand");
  const house = anchors.get("prompt");
  const flights: Flight[] = [];
  const fly = (seat: number, from: Point | null, to?: HTMLElement, lost = false, delay = 0) => {
    if (!from || !to) return;
    flights.push({ id: (flightIds += 1), seat, from, to: centre(to), lost, delay });
  };
  after.round.tokens.forEach((token, index) => {
    const { outcome } = token;
    if (!outcome || outcome.result === "missed" || before.round.tokens[index]?.outcome) return;
    const by = was.find((p) => p.id === outcome.by);
    if (!by) return;
    const pot = anchors.get(`pot:${by.id}`);
    const tokenElement = anchors.get(`token:${index}`);
    const card = tokenElement ? centre(tokenElement, hand) : null;
    if (outcome.result === "right") {
      fly(by.seat, card, pot);
    } else {
      fly(by.seat, card, house, true);
      for (let i = 0; i < by.points; i += 1)
        fly(by.seat, pot ? centre(pot) : null, house, true, i * 60);
    }
  });
  return flights;
}

export function ChipFlights({
  flights,
  onLanded,
}: {
  flights: Flight[];
  onLanded: (id: number) => void;
}) {
  return flights.map(({ id, seat, from, to, lost, delay }) => (
    <Stake
      key={id}
      className={styles.flying}
      style={
        {
          "--seat": seatColor(seat),
          "--from": `${from.x}px ${from.y}px`,
          "--to": `${to.x}px ${to.y}px`,
          "--landing": lost ? 0 : 1,
          animationDelay: `${delay}ms`,
        } as CSSProperties
      }
      onAnimationEnd={() => onLanded(id)}
    />
  ));
}

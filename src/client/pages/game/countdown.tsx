import { useState } from "react";

import styles from "./countdown.module.css";

type CountdownProps = {
  className: string;
  total: number;
  endsAt: number | null;
  pausedLeft: number | null;
  offset: number;
  hurry?: boolean;
};

export function Countdown(props: CountdownProps) {
  return <Running key={`${props.endsAt}:${props.pausedLeft}`} {...props} />;
}

function Running({ className, total, endsAt, pausedLeft, offset, hurry }: CountdownProps) {
  const [left] = useState(() => (endsAt === null ? pausedLeft : endsAt - Date.now() - offset) ?? 0);
  return (
    <span
      className={`${styles.countdown} ${hurry ? styles.hurry : ""} ${className}`}
      data-motion="essential"
      style={{
        animationDuration: `${total}ms`,
        animationDelay: `${Math.min(0, left - total)}ms`,
        animationPlayState: endsAt === null ? "paused" : "running",
      }}
    />
  );
}

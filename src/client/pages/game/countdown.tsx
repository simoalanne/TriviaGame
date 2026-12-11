import { useState } from "react";

import styles from "./countdown.module.css";

type CountdownProps = {
  className: string;
  total: number;
  endsAt: number;
  offset: number;
  hurry?: boolean;
};

export function Countdown(props: CountdownProps) {
  return <Running key={props.endsAt} {...props} />;
}

function Running({ className, total, endsAt, offset, hurry }: CountdownProps) {
  const [left] = useState(() => endsAt - Date.now() - offset);
  return (
    <span
      className={`${styles.countdown} ${hurry ? styles.hurry : ""} ${className}`}
      data-motion="essential"
      style={{
        animationDuration: `${total}ms`,
        animationDelay: `${Math.min(0, left - total)}ms`,
      }}
    />
  );
}

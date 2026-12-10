import type { CSSProperties, AnimationEventHandler } from "react";

import styles from "./stake.module.css";

export function Stake({
  className,
  style,
  onAnimationEnd,
}: {
  className: string;
  style: CSSProperties;
  onAnimationEnd?: AnimationEventHandler;
}) {
  return (
    <i className={`${styles.stake} ${className}`} style={style} onAnimationEnd={onAnimationEnd} />
  );
}

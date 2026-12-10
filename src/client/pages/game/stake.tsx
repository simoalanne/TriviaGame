import type { CSSProperties, AnimationEventHandler } from "react";

import "./stake.css";

export function Stake({
  className,
  style,
  onAnimationEnd,
}: {
  className: string;
  style: CSSProperties;
  onAnimationEnd?: AnimationEventHandler;
}) {
  return <i className={`stake ${className}`} style={style} onAnimationEnd={onAnimationEnd} />;
}

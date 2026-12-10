import { useEffect } from "react";

let keyboardUser = false;

export const finePointer = () => matchMedia("(pointer: fine)").matches;

export const fromKeyboard = () => keyboardUser && finePointer();

export const focusCard = (index: number) =>
  document.querySelector<HTMLElement>(`[data-token="${index}"] [data-front]`)?.focus();

export function useKeyboardTracking() {
  useEffect(() => {
    const keys = () => (keyboardUser = true);
    const pointer = () => (keyboardUser = false);
    addEventListener("keydown", keys);
    addEventListener("pointerdown", pointer);
    return () => {
      removeEventListener("keydown", keys);
      removeEventListener("pointerdown", pointer);
    };
  }, []);
}

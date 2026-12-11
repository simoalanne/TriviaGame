import { useState } from "react";

function createAnchors() {
  const elements = new Map<string, HTMLElement>();
  return {
    ref: (key: string) => (element: HTMLElement | null) => {
      if (!element) return;
      elements.set(key, element);
      return () => {
        if (elements.get(key) === element) elements.delete(key);
      };
    },
    get: (key: string) => elements.get(key),
  };
}

export const useAnchors = () => useState(createAnchors)[0];

export type Anchors = ReturnType<typeof createAnchors>;

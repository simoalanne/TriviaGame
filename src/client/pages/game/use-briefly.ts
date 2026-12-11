import { useEffect, useState } from "react";

/** A value that clears itself `ms` after it was last set; setting it again restarts the wait. */
export function useBriefly<T>(ms: number) {
  // Each set is a new object, so the effect reruns even when the value is the same.
  const [value, setValue] = useState<{ value: T } | null>(null);
  useEffect(() => {
    if (!value) return;
    const timer = setTimeout(() => setValue(null), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return [value?.value ?? null, (next: T) => setValue({ value: next })] as const;
}

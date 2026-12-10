import { appName, useMessages } from "../messages.ts";

export function Footer() {
  const t = useMessages();
  return (
    <footer className="flex justify-center gap-3.5 pt-4.5 text-xs text-muted">
      <span>{appName}</span>
      <span>{t.players}</span>
    </footer>
  );
}

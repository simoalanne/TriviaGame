import { CheckIcon, CopyIcon } from "lucide-react";

import { useMessages } from "../../messages.ts";
import { useBriefly } from "./use-briefly.ts";

/** Copies the game's invite link, showing a check for a moment once it's copied. */
export function InviteButton({
  code,
  onCopied,
  onCopyFailed,
}: {
  code: string;
  onCopied: () => void;
  onCopyFailed: (link: string) => void;
}) {
  const t = useMessages();
  const [copied, markCopied] = useBriefly<true>(1800);
  const link = `${location.origin}/g/${code}`;
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => {
        markCopied(true);
        onCopied();
      },
      () => onCopyFailed(link),
    );
  return (
    <button
      type="button"
      className="pill tracking-[0.14em] @max-[520px]:-order-1"
      onClick={copy}
      aria-label={t.copyInvite}
    >
      {code}
      {copied ? <CheckIcon className="text-(--color-right)" /> : <CopyIcon />}
    </button>
  );
}

import { XIcon } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { useMessages } from "../../messages.ts";

import styles from "./sheet.module.css";

type SheetProps = {
  label: string;
  note?: string;
  trigger: ReactNode;
  className: string;
  readOnly?: boolean;
  children: ReactNode;
};

export function Sheet({ label, note, trigger, className, readOnly = false, children }: SheetProps) {
  const t = useMessages();
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={label}
        onClick={() => ref.current?.showModal()}
      >
        {trigger}
      </button>
      <dialog ref={ref} className={styles.sheet} aria-label={label} closedby="any">
        <div className="grid gap-6 p-5">
          <form method="dialog" className="flex items-start justify-between gap-4">
            <div className="grid gap-1">
              <h2 className="font-display text-lg font-bold">{label}</h2>
              {note && <p className="text-sm text-muted">{note}</p>}
            </div>
            <button className="pill size-9 justify-center p-0" aria-label={t.close}>
              <XIcon />
            </button>
          </form>
          <fieldset disabled={readOnly} className="grid gap-6">
            {children}
          </fieldset>
        </div>
      </dialog>
    </>
  );
}

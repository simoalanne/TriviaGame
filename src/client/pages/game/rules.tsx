import { CircleQuestionMarkIcon } from "lucide-react";

import { useMessages } from "../../messages.ts";
import { Sheet } from "./sheet.tsx";

export function Rules({ className }: { className: string }) {
  const t = useMessages();
  return (
    <Sheet label={t.rules} trigger={<CircleQuestionMarkIcon />} className={className}>
      <ul className="grid list-disc gap-2 pl-5 text-[15px] leading-snug marker:text-token">
        {t.ruleList.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </Sheet>
  );
}

import type { UserSummary } from '@liveboard/shared';
import { colorFor, initialsOf } from '../lib/people';

export function Avatar({ user, label }: { user: UserSummary; label?: string }) {
  return (
    <span
      title={label ?? user.name}
      style={{ backgroundColor: colorFor(user.id) }}
      className="inline-flex h-7 w-7 shrink-0 select-none items-center justify-center rounded-full text-[11px] font-semibold text-white"
    >
      {initialsOf(user.name)}
    </span>
  );
}

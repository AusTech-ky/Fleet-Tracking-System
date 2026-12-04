import { Badge } from './ui';
import type { Role } from '@/lib/types';

/**
 * A role, as a coloured pill.
 *
 * The colours are a privilege ladder — brand for admin, amber for operator,
 * neutral for viewer — so the strongest account reads strongest at a glance
 * and the list can be skimmed for admins without reading any words.
 *
 * Green and red are deliberately not used here even though they were free:
 * the column beside this one is the account's status, where green means
 * active and red means disabled. Two scales sharing a palette on one row
 * would make "admin" and "active" look like the same kind of fact.
 */
const ROLE_TONE: Record<Role, string> = {
  admin: 'brand',
  operator: 'amber',
  viewer: 'slate',
};

export function RoleBadge({ role }: { role: Role }) {
  return <Badge tone={ROLE_TONE[role] ?? 'slate'}>{role}</Badge>;
}

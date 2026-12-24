import { ArrowRight, Mail, Phone, StickyNote, type LucideIcon } from 'lucide-react';
import type { ActivityType } from '../api/activities';
import { ACTIVITY_TYPES } from '../lib/stages';

export const ACTIVITY_ICONS: Record<ActivityType, LucideIcon> = {
  note: StickyNote,
  call: Phone,
  email: Mail,
  stage_change: ArrowRight,
};

/** The type icon in a soft colour circle. */
export function ActivityIcon({ type }: { type: ActivityType }) {
  const Icon = ACTIVITY_ICONS[type];
  const look = ACTIVITY_TYPES[type];
  return (
    <span
      className="activity-icon"
      style={{ background: look.tint, color: look.text }}
      title={look.label}
    >
      <Icon size={15} aria-hidden="true" />
      <span className="visually-hidden">{look.label}</span>
    </span>
  );
}

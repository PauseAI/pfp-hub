import { initialsOf } from '@/lib/format'
import { Icon, type IconName } from '../icon'

// What the pages of Messages (view.tsx, on the server) and their pieces in the browser
// (conversation.tsx, menu.tsx, emoji-picker.tsx) draw alike: a person's circle and a group's
// mark, and the looks of a message's tools, the prototype's (the vault's project ",create
// messaging prototype", its components/messages/parts.tsx). Nothing here runs in the browser:
// a string that a module of `'use client'` exports reaches the server as a reference, no string.

/** A person's circle, with their initials. */
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span
      className="grid flex-none place-items-center rounded-full border border-line bg-paper font-extrabold"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  )
}

/** A team's or a project's round mark, in blue; `icon` in place of its own (an event's). */
export function GroupMark({
  team,
  size = 36,
  icon,
}: {
  team: boolean
  size?: number
  icon?: IconName
}) {
  return (
    <span
      className="grid flex-none place-items-center rounded-full bg-blue-tint text-blue"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }}
      aria-hidden="true"
    >
      <Icon name={icon ?? (team ? 'users' : 'flag')} />
    </span>
  )
}

/** A tool on a message: an icon button, framed in the laptop's bar (the prototype's `TOOL`). */
export const TOOL =
  'grid size-8 cursor-pointer place-items-center rounded-[6px] text-lg hover:bg-paper-2 pointer-coarse:text-muted'

/** An item of a message's menu (menu.tsx): a link or a button of a form, with its icon. */
export const MENU_ITEM =
  'flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[15px] font-semibold hover:bg-paper-2'

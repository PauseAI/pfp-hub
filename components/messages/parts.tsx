import { initialsOf } from '@/lib/format'
import { Icon } from '../icon'

// What the pages of Messages (view.tsx, on the server) and their pieces in the browser
// (conversation.tsx) draw alike: a person's circle and a group's mark, the prototype's (the
// vault's project ",create messaging prototype", its components/messages/parts.tsx).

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

/** A team's or a project's round mark, in blue. */
export function GroupMark({ team, size = 36 }: { team: boolean; size?: number }) {
  return (
    <span
      className="grid flex-none place-items-center rounded-full bg-blue-tint text-blue"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }}
      aria-hidden="true"
    >
      <Icon name={team ? 'users' : 'flag'} />
    </span>
  )
}

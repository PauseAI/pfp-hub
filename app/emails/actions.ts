'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { setEventEmails } from '@/data/events'
import { setEmailSetting } from '@/data/messages'
import { getPerson } from '@/data/people'
import { setProjectEmails } from '@/data/projects'
import { EMAILS_PATH, readStops } from '@/lib/email-links'
import { readEmailChanges } from '@/lib/messages'
import { oneLine } from '@/lib/text'

/**
 * Save, on the page an email's link opens without signing in (the vault's project ",implement
 * messaging in the hub", Spec 19): of the conversations the link names, for its reader, each line
 * whose select was changed is emailed as it says, for what is written from now on; and where it
 * names `projects`, whether a team's new project is emailed (rule 65), and where it names `events`,
 * whether a new event of a team or a project is (rule 72), where that was changed.
 * Nothing else changes, and a link whose signature does not hold changes nothing.
 */
export async function saveByLink(formData: FormData): Promise<void> {
  const query = {
    for: oneLine(formData.get('for')),
    c: oneLine(formData.get('c')),
    sig: oneLine(formData.get('sig')),
  }
  const stops = await readStops(query)
  const person = stops && (await getPerson(stops.person))
  if (stops && person) {
    const named = new Set(stops.lines.map(([id]) => id))
    for (const [of, line, frequency] of readEmailChanges(formData)) {
      if ('conversation' in of && named.has(of.conversation)) {
        await setEmailSetting(person, of, line, frequency)
      }
    }
    const projects = oneLine(formData.get('projects'))
    if (stops.projects && projects && projects !== oneLine(formData.get('was:projects'))) {
      await setProjectEmails(person, projects === 'on')
    }
    const events = oneLine(formData.get('events'))
    if (stops.events && events && events !== oneLine(formData.get('was:events'))) {
      await setEventEmails(person, events === 'on')
    }
    revalidatePath('/', 'layout')
  }
  redirect(`${EMAILS_PATH}?${new URLSearchParams({ ...query, saved: '1' })}`)
}

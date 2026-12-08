'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { setCircles } from '@/data/circle-digests'
import { setEmailSetting } from '@/data/messages'
import { getPerson } from '@/data/people'
import { setProjectEmails } from '@/data/projects'
import { setLocalGroupEmails } from '@/data/teams'
import { circlesChangeOf } from '@/lib/circle-digests'
import { EMAILS_PATH, readStops } from '@/lib/email-links'
import { readEmailChanges } from '@/lib/messages'
import { oneLine } from '@/lib/text'

/**
 * Save, on the page an email's link opens without signing in (the vault's project ",implement
 * messaging in the hub", Spec 19): of the conversations the link names, for its reader, each line
 * whose select was changed is emailed as it says, for what is written from now on; and where it
 * names `groups`, whether a local group established near them is emailed (rule 64), where it
 * names `projects`, whether a team's new project is (rule 65), and where it names `circles`,
 * whether new local circles near them are (rule 69), each where that was changed.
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
    const groups = oneLine(formData.get('groups'))
    if (stops.groups && groups && groups !== oneLine(formData.get('was:groups'))) {
      await setLocalGroupEmails(person, groups === 'on')
    }
    const projects = oneLine(formData.get('projects'))
    if (stops.projects && projects && projects !== oneLine(formData.get('was:projects'))) {
      await setProjectEmails(person, projects === 'on')
    }
    const circles = circlesChangeOf(formData)
    if (stops.circles && circles !== null) await setCircles(person, circles)
    revalidatePath('/', 'layout')
  }
  redirect(`${EMAILS_PATH}?${new URLSearchParams({ ...query, saved: '1' })}`)
}

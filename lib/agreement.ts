import { nameTooLong, oneLine } from './text'

// The volunteer agreement (rule 66 of data/rules.ts; the vault's item "have volunteers sign the
// volunteer agreement after approval", as Simon and Matilda settled it on 2026-12-04): a
// document of the core team's, which whoever is in the hub signs by typing their full name,
// in the application or, of whoever got in without it, on its own page before any other.

/**
 * The version that everyone in the hub has to have signed: the number at the document's foot
 * ("Version 1, December 2026"). Raised with a new version of the document, it has everyone
 * sign again, on their next visit.
 */
export const AGREEMENT_VERSION = 1

/** The documents it signs: the agreement, and the Code of Conduct, which it binds to. */
export const AGREEMENT_URL =
  'https://docs.google.com/document/d/10bQ9W3e7_Rsz3uuRASx_Z48YYiVvivsYVyhMO660eAo/edit'
export const CODE_OF_CONDUCT_URL =
  'https://docs.google.com/document/d/1ofos45VZudsMD1vuh_801_osQXUMqFUIkt-wDTgbiCU/edit'

/** The page that every page of the hub sends whoever has not signed it to. */
export const AGREEMENT_PATH = '/agreement'

/** The admins' list of who has signed it, from beside the title of Applications. */
export const SIGNED_PATH = '/applications/agreement'

/**
 * The signature of a form that carries the agreement's fields (components/way-in.tsx,
 * `AgreementFields`): the full name typed, where both boxes are ticked; else null.
 */
export function readSignature(form: FormData): string | null {
  const name = oneLine(form.get('signature'))
  const ticked = form.get('agree') === 'on' && form.get('adult') === 'on'
  return ticked && name && !nameTooLong(name) ? name : null
}

/** What a form that came back without a signature says. */
export const UNSIGNED = 'Tick both boxes and type your full name to sign the volunteer agreement.'

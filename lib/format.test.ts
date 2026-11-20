import { describe, expect, it } from 'vitest'
import {
  activeLabel,
  eventDayLabel,
  firstNameOf,
  greetingNameOf,
  initialsOf,
  milesLabel,
  minutesLabel,
  webLink,
} from './format'

describe('names', () => {
  it('greets with the first word', () => {
    expect(firstNameOf(' Jordan  Lee Miller ')).toBe('Jordan')
    expect(firstNameOf('')).toBe('')
  })

  it('greets in an email only with a first word that looks like a name', () => {
    expect(greetingNameOf('jordan Miller')).toBe('Jordan')
    expect(greetingNameOf("Mary-Jane O'Brien")).toBe('Mary-Jane')
    expect(greetingNameOf('D’Angelo')).toBe('D’Angelo')
    expect(greetingNameOf('José')).toBe('José')
    expect(greetingNameOf('Chloé')).toBe('Chloé')
    expect(greetingNameOf('')).toBeNull()
    expect(greetingNameOf('-Jo')).toBeNull()
    expect(greetingNameOf('Jo--Ann')).toBeNull()
    expect(greetingNameOf('evil.com')).toBeNull()
    expect(greetingNameOf('https://x.io')).toBeNull()
    expect(greetingNameOf('J0rdan')).toBeNull()
    expect(greetingNameOf('A'.repeat(21))).toBeNull()
    expect(greetingNameOf('A'.repeat(20))).toBe('A'.repeat(20))
  })

  it('takes the initials of the first and last word, else of the address', () => {
    expect(initialsOf('Jordan Lee Miller')).toBe('JM')
    expect(initialsOf('jordan')).toBe('J')
    expect(initialsOf('', 'jordan@example.com')).toBe('J')
    expect(initialsOf('  ', '')).toBe('?')
  })
})

describe('minutesLabel', () => {
  it('says minutes under an hour, and hours to the half above', () => {
    expect(minutesLabel(2)).toBe('2 min')
    expect(minutesLabel(45)).toBe('45 min')
    expect(minutesLabel(60)).toBe('1 hour')
    expect(minutesLabel(90)).toBe('1.5 hours')
    expect(minutesLabel(120)).toBe('2 hours')
  })
})

describe('activeLabel', () => {
  it('says how long ago someone was last in the hub, in days, weeks or months', () => {
    const today = '2026-11-19'
    expect(activeLabel('2026-11-19', today)).toBe('Active today')
    expect(activeLabel('2026-11-18', today)).toBe('Active yesterday')
    expect(activeLabel('2026-11-06', today)).toBe('Active 13 days ago')
    expect(activeLabel('2026-11-05', today)).toBe('Active 2 weeks ago')
    expect(activeLabel('2026-09-01', today)).toBe('Active 3 months ago')
  })
})

describe('milesLabel', () => {
  it('rounds to whole miles, never under one', () => {
    expect(milesLabel(33.5)).toBe('34 mi from you')
    expect(milesLabel(0)).toBe('1 mi from you')
    expect(milesLabel(1135.8)).toBe('1,136 mi from you')
  })
})

describe('webLink', () => {
  it('links an http or https address and names it by host and path', () => {
    expect(webLink('https://www.lu.ma/pfp-detroit/')).toEqual({
      href: 'https://www.lu.ma/pfp-detroit/',
      host: 'lu.ma',
      text: 'lu.ma/pfp-detroit',
    })
    expect(webLink('http://act.controlai.org')).toMatchObject({
      host: 'act.controlai.org',
      text: 'act.controlai.org',
    })
  })

  it('links nothing else', () => {
    for (const not of [null, undefined, '', 'lu.ma/x', '/sign-in', 'javascript:alert(1)']) {
      expect(webLink(not)).toBeNull()
    }
    expect(webLink('JAVASCRIPT:alert(1)')).toBeNull()
    expect(webLink('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(webLink('mailto:hello@peopleforapause.org')).toBeNull()
  })
})

describe('days', () => {
  it('names an event’s day with its weekday', () => {
    expect(eventDayLabel('2026-12-03')).toBe('Thu, Dec 3')
    expect(eventDayLabel('2026-11-23')).toBe('Mon, Nov 23')
  })
})

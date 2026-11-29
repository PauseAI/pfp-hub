import { describe, expect, it } from 'vitest'
import { readResource, readSectionName } from './resources'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

describe('readResource', () => {
  const resource = { sectionId: 'a-section', title: ' The  guide ', description: '' }

  it('takes a link to the web or to a page of the hub', () => {
    expect(readResource(form({ ...resource, url: 'https://docs.google.com/x' }))).toEqual({
      sectionId: 'a-section',
      title: 'The guide',
      url: 'https://docs.google.com/x',
      description: '',
    })
    expect(readResource(form({ ...resource, url: '/resources/comms-strategy' }))?.url).toBe(
      '/resources/comms-strategy',
    )
  })

  it('refuses no link, a link no page may link, no title and no section, saying why', () => {
    for (const url of ['', ' ', 'javascript:alert(1)', '//example.org', 'docs.google.com/x']) {
      expect(readResource(form({ ...resource, url })), url).toBeNull()
    }
    expect(readResource(form({ ...resource, url: '/projects', title: ' ' }))).toBeNull()
    expect(readResource(form({ ...resource, url: '/projects', sectionId: '' }))).toBeNull()
    const why: string[] = []
    expect(readResource(form({ ...resource, title: '', url: '' }), why)).toBeNull()
    expect(why).toEqual(['The title is empty.', 'The link is empty.'])
    // Its texts as long as they are (since 2026-11-29).
    const long = { title: 't'.repeat(1_000), description: 'd'.repeat(1_000) }
    const url = `https://example.org/${'p'.repeat(2_000)}`
    expect(readResource(form({ ...resource, ...long, url }))).toMatchObject({ ...long, url })
  })
})

describe('readSectionName', () => {
  it('takes a name, as one line', () => {
    expect(readSectionName(form({ name: ' Comms\n and press ' }))).toBe('Comms and press')
    expect(readSectionName(form({ name: ' ' }))).toBeNull()
    expect(readSectionName(form({ name: 'x'.repeat(1_000) }))).toHaveLength(1_000)
  })
})

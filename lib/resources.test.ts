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

  it('refuses no link, a link no page may link, no title, no section, and what is too long', () => {
    for (const url of ['', ' ', 'javascript:alert(1)', '//example.org', 'docs.google.com/x']) {
      expect(readResource(form({ ...resource, url })), url).toBeNull()
    }
    expect(readResource(form({ ...resource, url: '/projects', title: ' ' }))).toBeNull()
    expect(readResource(form({ ...resource, url: '/projects', sectionId: '' }))).toBeNull()
    expect(readResource(form({ ...resource, url: '/projects', title: 'x'.repeat(101) }))).toBeNull()
    expect(
      readResource(form({ ...resource, url: '/projects', description: 'x'.repeat(201) })),
    ).toBeNull()
  })
})

describe('readSectionName', () => {
  it('takes a name, as one line', () => {
    expect(readSectionName(form({ name: ' Comms\n and press ' }))).toBe('Comms and press')
    expect(readSectionName(form({ name: ' ' }))).toBeNull()
    expect(readSectionName(form({ name: 'x'.repeat(101) }))).toBeNull()
  })
})

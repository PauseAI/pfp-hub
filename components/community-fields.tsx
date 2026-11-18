'use client'

import { useState } from 'react'
import { TextField } from './form'

/**
 * The fields of "Create your local community" (Spec 18): the town, and the community's name,
 * which follows from it as it is typed. A client component for that alone; in the hub the
 * server would name the community.
 */
export function CommunityFields({ town: first }: { town: string }) {
  const [town, setTown] = useState(first)
  return (
    <>
      <TextField
        name="town"
        label="Town"
        value={town}
        onChange={(event) => setTown(event.target.value)}
      />
      <div className="flex flex-col gap-1.5">
        <p className="text-[17px] font-bold">Name</p>
        <p className="text-xl font-extrabold tracking-[-0.02em]" data-testid="community-name">
          People for a Pause {town.trim() || '…'}
        </p>
      </div>
    </>
  )
}

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { Markdown } from '@/components/markdown'
import { TaskFacts } from '@/components/project-view'
import { TaskResult, TaskSteps } from '@/components/task-view'
import { Crumb, Empty, PageHead } from '@/components/ui'
import { getProject } from '@/data/projects'
import { groupPath, stepPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// A collab's tasks all in full, one below the other, to read (the vault's project ",get
// protest project template live on the hub", Spec 19; since 2026-11-28), for whoever may open
// the project, a template's too: each task's title, which opens its page, whose it is,
// whether it is done or else the day it is due, its how-to, its steps, ticked or not, and
// where its result is, to whoever reads results (rule 31). Nothing is done here: a task is
// taken, ticked and marked done on its own page. The project's page leads here from below its
// tasks.
export default async function AllTasksPage({ params }: PageProps<'/projects/[slug]/tasks'>) {
  const person = await requireInHub()
  const project = await getProject(person, (await params).slug)
  if (!project || project.kind !== 'collab') notFound()
  const { tasks } = project

  return (
    <HubFrame person={person} tab="projects">
      <Crumb href={groupPath(project)}>{project.name}</Crumb>
      <PageHead
        eyebrow={tasks.length === 1 ? '1 task' : `All ${tasks.length} tasks`}
        title={project.name}
      />
      {tasks.length === 0 && <Empty testId="no-tasks">No tasks yet.</Empty>}
      <div data-testid="all-tasks">
        {tasks.map((task, index) => (
          <section
            key={task.id}
            className="border-line not-first:mt-10 not-first:border-t not-first:pt-8"
            data-testid="all-tasks-task"
          >
            <h2 className="text-2xl leading-[1.2] font-extrabold tracking-[-0.02em]">
              <Link href={stepPath(project, index + 1)} className="hover:underline">
                {index + 1}. {task.title}
              </Link>
            </h2>
            <div className="mt-1.5 mb-4">
              <TaskFacts task={task} />
            </div>
            {task.body && <Markdown>{task.body}</Markdown>}
            {task.steps.length > 0 && <TaskSteps steps={task.steps} ticks={false} id="" />}
            {task.done && task.result && <TaskResult result={task.result} />}
          </section>
        ))}
      </div>
    </HubFrame>
  )
}

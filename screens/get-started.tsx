import Link from 'next/link'
import { progressOf } from '@/components/group-card'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import {
  Block,
  button,
  Crumb,
  DoneLine,
  MetaItem,
  MetaList,
  PageHead,
  quietAction,
  textLink,
} from '@/components/ui'
import { at, dmPage, GET_STARTED as PAGE, personPage, PROJECTS, stepPage } from '@/lib/links'
import { GET_STARTED, PEOPLE, PFP_TEAM, type Step, type View } from '@/world'

/** The step that is "Ask the PFP team" (Spec 18): the one of Get started's steps with a page here. */
export const ASK_STEP = GET_STARTED.steps.findIndex((step) => step.optional) + 1

/**
 * Get started, as on `main` (the steps of its components/project-view.tsx): the quest everyone
 * is in, its steps with the next one highlighted. Its last step, optional as the one that
 * connected Discord was, is "Ask the PFP team" (Spec 18), and the only one that opens a page.
 */
export function GetStartedPage({ view }: { view: View }) {
  const me = view.me.id
  const { done, of, next } = progressOf(me)
  return (
    <HubFrame view={view} tab="projects">
      <Crumb href={at(view.state, PROJECTS)}>Projects</Crumb>
      <PageHead title={GET_STARTED.name}>
        <MetaList>
          <MetaItem>
            Quest · {done} of {of} done
          </MetaItem>
          <MetaItem icon="clock">{GET_STARTED.time}</MetaItem>
        </MetaList>
      </PageHead>
      <p className="prose">{GET_STARTED.description}</p>
      <Block title="Your steps" id="steps" testId="steps">
        <div
          className="mb-3 h-2 overflow-hidden rounded-full bg-line"
          role="img"
          aria-label={`${done} of ${of} done`}
        >
          <span className="block h-full bg-ink" style={{ width: `${(100 * done) / of}%` }} />
        </div>
        <ol className="panel overflow-hidden">
          {GET_STARTED.steps.map((step, index) => {
            const isDone = step.done.includes(me)
            const isNext = step === next
            const mark = isNext
              ? 'border-blue text-blue'
              : isDone
                ? 'border-ink text-ink'
                : 'border-line-strong text-muted'
            const title = `font-bold ${isNext ? 'text-[19px]' : 'text-[17px]'} ${isDone ? 'text-muted' : ''}`
            return (
              <li
                key={step.title}
                className={`relative flex items-start gap-3.5 border-line px-4 py-3.5 not-first:border-t ${isNext ? 'bg-blue-tint shadow-[inset_6px_0_0_var(--color-blue)]' : ''}`}
                data-testid={isNext ? 'step-next' : isDone ? 'step-done' : 'step'}
              >
                <span
                  className={`grid size-7 flex-none place-items-center rounded-full border-2 bg-paper text-sm font-extrabold ${mark}`}
                >
                  {isDone ? <Icon name="check" /> : index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  {isNext && (
                    <span className="block text-xs font-extrabold tracking-[0.07em] text-blue uppercase">
                      Up next
                    </span>
                  )}
                  {index + 1 === ASK_STEP ? (
                    <Link
                      href={at(view.state, stepPage(ASK_STEP))}
                      className={`${title} after:absolute after:inset-0 hover:underline`}
                      data-testid="ask-step"
                    >
                      {step.title}
                    </Link>
                  ) : (
                    <span className={title}>{step.title}</span>
                  )}
                  {step.optional && <span className="block text-[15px] text-muted">Optional</span>}
                  {isNext && (
                    <span
                      className="mt-2.5 flex w-fit items-center gap-1.5 rounded-control bg-red px-3.5 py-1.5 text-[15px] font-bold text-paper"
                      aria-hidden="true"
                    >
                      Start <Icon name="right" />
                    </span>
                  )}
                </div>
                <span className="flex-none pt-[3px] text-sm text-muted">
                  {isDone ? 'Done' : `${step.minutes} min`}
                </span>
              </li>
            )
          })}
        </ol>
      </Block>
    </HubFrame>
  )
}

/**
 * The page of Get started's step "Ask the PFP team" (Spec 18), as a step's page on `main` (its
 * components/step-view.tsx): the how-to, and the button that opens the DM with the admin who
 * looks after volunteers, where "Connect Discord" stood.
 */
export function AskStepPage({ view, step }: { view: View; step: Step }) {
  const isDone = step.done.includes(view.me.id)
  return (
    <HubFrame view={view} tab="projects">
      <Crumb href={at(view.state, PAGE)}>{GET_STARTED.name}</Crumb>
      <PageHead title={step.title}>
        <MetaList>
          <MetaItem>
            Step {ASK_STEP} of {GET_STARTED.steps.length} · Optional
          </MetaItem>
          <MetaItem icon="clock">{step.minutes} min</MetaItem>
          <MetaItem icon="user">
            <Link
              href={at(view.state, personPage(PFP_TEAM, view.me.id))}
              className={textLink}
              data-testid="pfp-team"
            >
              {PEOPLE[PFP_TEAM].name}
            </Link>
          </MetaItem>
        </MetaList>
      </PageHead>
      <p className="prose" data-testid="how-to">
        {step.body}
      </p>
      <div className="mt-8 border-t border-line pt-6" data-testid="step-actions">
        {isDone ? (
          <DoneLine
            undo={
              <button type="button" className={`${quietAction} min-h-11 px-1.5`}>
                Undo
              </button>
            }
          />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={at(view.state, dmPage(PFP_TEAM))}
              className={button.primary}
              data-testid="step-action"
            >
              Ask the PFP team
            </Link>
            <button type="button" className={button.secondary} data-testid="mark-done">
              <Icon name="check" /> Mark done
            </button>
          </div>
        )}
      </div>
    </HubFrame>
  )
}

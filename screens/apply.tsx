import { CheckedForm } from '@/components/checked-form'
import {
  CheckBox,
  Choice,
  FormActions,
  Note,
  TagPicker,
  TextArea,
  TextField,
} from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, PageHead, PrivacyLink } from '@/components/ui'
import { firstNameOf } from '@/lib/format'
import { at } from '@/lib/links'
import { HOURS, TAGS, type View } from '@/world'

/**
 * Apply to join the hub: what the welcome email's button opens. Name, email and ZIP code came
 * with the signup on the website, so they are not asked again. Every question needs an answer
 * but the two that say "(optional)", at least one tag has to be picked and the box ticked:
 * until then Apply leads nowhere (components/checked-form.tsx). Whether someone has been to an
 * event, and to which, is for whoever decides the application, and never shows on their profile.
 */
export function ApplyPage({ view }: { view: View }) {
  return (
    <HubFrame view={view}>
      <PageHead eyebrow={`Welcome, ${firstNameOf(view.me.name)}`} title="Apply to join" />
      <CheckedForm to={at('waiting')} needOne="interests" testId="application">
        <TextArea name="about" label="Tell us about yourself" required testId="about" />
        <TextArea
          name="why"
          label="Why do you care about AI risk?"
          rows={3}
          required
          testId="why"
        />
        <TagPicker
          name="interests"
          legend="What would you like to help with?"
          tags={TAGS}
          testId="interests"
        />
        <TextField name="other" label="Something else" optional />
        <TextArea
          name="experience"
          label="What experience do you have with this?"
          note="It’s fine if it’s not much."
          rows={3}
          required
          testId="experience"
        />
        <Choice
          name="hours"
          legend="How many hours a week would you like to volunteer?"
          options={HOURS}
          required
          testId="hours"
        />
        {/* The name of the event is asked of whoever says yes. */}
        <div className="group flex flex-col gap-3">
          <Choice
            name="event"
            legend="Have you been to one of our events?"
            options={{ yes: 'Yes', no: 'No' }}
            required
            testId="event"
          />
          <div className="hidden group-has-[[value=yes]:checked]:block">
            <TextField name="which-event" label="Which one?" optional />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 border-l-4 border-red pl-3">
          <CheckBox
            name="commitment"
            label="Over the next month I’ll put in at least 5 hours."
            required
            testId="commitment"
          />
          <Note of="commitment">
            Membership starts as a one-month trial. After it you can renew this and ask to become a
            permanent member.
          </Note>
        </div>
        <div className="border-l-4 border-blue pl-3">
          <Note of="visibility">
            Members of the hub see your name, town and Discord name and what you answer here, except
            on our events. They never see your email address.
          </Note>
        </div>
        <FormActions>
          <button className={button.primary} data-testid="apply">
            Apply
          </button>
          <PrivacyLink />
        </FormActions>
      </CheckedForm>
    </HubFrame>
  )
}

import {
  CheckBox,
  Choice,
  FormActions,
  FormCard,
  Note,
  TagPicker,
  TextArea,
} from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Act } from '@/components/mock'
import { button, PageHead, PrivacyLink } from '@/components/ui'
import { firstNameOf } from '@/lib/format'
import { at } from '@/lib/links'
import { HOURS, LOCAL_ORGANIZING, TAGS, type View } from '@/world'

/**
 * Apply to join the hub: what the welcome email's button opens. Name, email and ZIP code came
 * with the signup on the website, so they are not asked again. Whether someone has been to an
 * event is for whoever decides the application, and never shows on their profile.
 */
export function ApplyPage({ view }: { view: View }) {
  return (
    <HubFrame view={view}>
      <PageHead eyebrow={`Welcome, ${firstNameOf(view.me.name)}`} title="Apply to join" />
      <FormCard testId="application">
        <TextArea name="about" label="Tell us about yourself" testId="about" />
        <TextArea name="why" label="Why do you care about AI risk?" rows={3} testId="why" />
        <TagPicker
          name="interests"
          legend="What would you like to help with?"
          tags={TAGS}
          first={LOCAL_ORGANIZING}
          testId="interests"
        />
        <TextArea
          name="experience"
          label="What experience do you have with this?"
          optional
          rows={3}
          testId="experience"
        />
        <Choice
          name="hours"
          legend="How many hours a week would you like to volunteer?"
          options={HOURS}
          testId="hours"
        />
        <Choice
          name="event"
          legend="Have you been to one of our events?"
          options={{ yes: 'Yes', no: 'No' }}
          testId="event"
        />
        <div className="flex flex-col gap-1.5">
          <CheckBox
            name="commitment"
            label="Over the next month I’ll put in at least 5 hours."
            testId="commitment"
          />
          <Note of="commitment">
            Membership starts as a one-month trial. After it we ask whether you want to stay on as a
            member.
          </Note>
        </div>
        <div className="border-l-4 border-blue pl-3">
          <Note of="visibility">
            Members of the hub see your name, town, interests and Discord name, never your email
            address.
          </Note>
        </div>
        <FormActions>
          <Act to={at('waiting')} className={button.primary} testId="apply">
            Apply
          </Act>
          <PrivacyLink />
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}

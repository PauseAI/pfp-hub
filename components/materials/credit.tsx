import { Icon } from '@/components/icon'

/**
 * The credit the tools owe PauseAI, whose website's tools they are, under CC BY 4.0, which asks
 * for it (README, Materials; CLAUDE.md, rule 5).
 */
export function Credit({ tool, href }: { tool: string; href: string }) {
  return (
    <p className="mt-10 text-[13px] text-muted" data-testid="credit">
      Based on{' '}
      <a href={href} target="_blank" rel="noopener noreferrer" className="underline hover:text-ink">
        PauseAI’s {tool}
        <Icon name="external" className="ml-1" />
      </a>{' '}
      by Harry Turnbull ·{' '}
      <a
        href="https://creativecommons.org/licenses/by/4.0/"
        target="_blank"
        rel="noopener noreferrer"
        className="underline hover:text-ink"
      >
        CC BY 4.0
        <Icon name="external" className="ml-1" />
      </a>
    </p>
  )
}

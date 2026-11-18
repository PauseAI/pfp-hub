import Link from 'next/link'
import { textLink } from '@/components/ui'

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-[800px] px-4 py-10 sm:px-6">
      <p className="text-lg">
        There’s no page here.{' '}
        <Link href="/" className={textLink}>
          The prototype’s states
        </Link>
      </p>
    </main>
  )
}

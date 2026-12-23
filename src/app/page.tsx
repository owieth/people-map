import { APP_DESCRIPTION, APP_NAME } from '@/config';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <h1 className="font-serif text-4xl font-semibold text-balance">
        {APP_NAME}
      </h1>
      <p className="mt-4 text-lg text-pretty text-ink-muted">
        {APP_DESCRIPTION}
      </p>
    </main>
  );
}

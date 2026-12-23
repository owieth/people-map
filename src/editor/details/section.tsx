import { type ReactNode, useId } from 'react';

export function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 border-t border-line pt-5"
    >
      <h3 id={id} className="font-serif text-lg font-semibold">
        {title}
      </h3>
      {children}
    </section>
  );
}

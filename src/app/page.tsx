import { Suspense } from 'react';
import { LocalApp } from './local-app';

export default function HomePage() {
  return (
    <Suspense>
      <LocalApp />
    </Suspense>
  );
}

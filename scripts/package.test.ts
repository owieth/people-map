import { expect, it } from 'vitest';
import packageJson from '../package.json';

it('pins every dependency to an exact version', () => {
  const versions = Object.entries({
    ...packageJson.dependencies,
    ...packageJson.devDependencies,
  });
  const ranges = versions.filter(
    ([, version]) => !/^\d+\.\d+\.\d+$/.test(version)
  );
  expect(ranges).toEqual([]);
});

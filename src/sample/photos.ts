import type { PhotoId } from '@/model';

/**
 * The avatar behind each `photoId` of the sample map, as a URL of the app's own
 * files. Drawn for this project by `avatars/generate.mjs`; 512 px WebP.
 */
export const SAMPLE_PHOTO_URLS: ReadonlyMap<PhotoId, string> = new Map(
  Object.entries({
    'sample-arthur': new URL('./avatars/arthur.webp', import.meta.url),
    'sample-ben': new URL('./avatars/ben.webp', import.meta.url),
    'sample-clara': new URL('./avatars/clara.webp', import.meta.url),
    'sample-daniel': new URL('./avatars/daniel.webp', import.meta.url),
    'sample-diane': new URL('./avatars/diane.webp', import.meta.url),
    'sample-edith': new URL('./avatars/edith.webp', import.meta.url),
    'sample-ella': new URL('./avatars/ella.webp', import.meta.url),
    'sample-george': new URL('./avatars/george.webp', import.meta.url),
    'sample-grace': new URL('./avatars/grace.webp', import.meta.url),
    'sample-hannah': new URL('./avatars/hannah.webp', import.meta.url),
    'sample-harold': new URL('./avatars/harold.webp', import.meta.url),
    'sample-helen': new URL('./avatars/helen.webp', import.meta.url),
    'sample-james': new URL('./avatars/james.webp', import.meta.url),
    'sample-julia': new URL('./avatars/julia.webp', import.meta.url),
    'sample-kate': new URL('./avatars/kate.webp', import.meta.url),
    'sample-laura': new URL('./avatars/laura.webp', import.meta.url),
    'sample-lucy': new URL('./avatars/lucy.webp', import.meta.url),
    'sample-margaret': new URL('./avatars/margaret.webp', import.meta.url),
    'sample-mia': new URL('./avatars/mia.webp', import.meta.url),
    'sample-oliver': new URL('./avatars/oliver.webp', import.meta.url),
    'sample-peter': new URL('./avatars/peter.webp', import.meta.url),
    'sample-robert': new URL('./avatars/robert.webp', import.meta.url),
    'sample-susan': new URL('./avatars/susan.webp', import.meta.url),
    'sample-theo': new URL('./avatars/theo.webp', import.meta.url),
  }).map(([photoId, url]) => [photoId, url.href])
);

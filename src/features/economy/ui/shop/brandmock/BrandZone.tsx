// MOCK (docs/BRAND_CHOICE.md): what stands in the middle of the shop: the list of one category, or two of its parts side by side.
import type { ComponentProps, JSX } from 'preact';
import { BrandCompare } from './BrandCompare';
import { BrandList } from './BrandList';
import { comparing, marked } from './state';

export function BrandZone({ s, section, shown, setPicked }: ComponentProps<typeof BrandList>): JSX.Element {
  return comparing.value ? (
    <BrandCompare s={s} ids={marked.value} />
  ) : (
    <BrandList s={s} section={section} shown={shown} setPicked={setPicked} />
  );
}

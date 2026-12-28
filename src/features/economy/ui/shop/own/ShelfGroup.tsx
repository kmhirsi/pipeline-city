import type { ComponentChildren, JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { kindIcon, kindLabel } from '../shopdata';

type IconId = Parameters<typeof Icon>[0]['name'];

/** One group of the shelf: a kind of part under its name (`kind`), or another group with its own name and icon. */
export function ShelfGroup(
  props: { children: ComponentChildren } & ({ kind: string } | { icon: IconId; name: string }),
): JSX.Element {
  const { icon, name } =
    'kind' in props
      ? { icon: kindIcon(props.kind), name: kindLabel(props.kind) }
      : { icon: props.icon, name: props.name };
  return (
    <div class="inv-group">
      <div class="inv-gname" title={name}>
        <Icon name={icon} size={12} /> {name}
      </div>
      <div class="inv-tiles">{props.children}</div>
    </div>
  );
}

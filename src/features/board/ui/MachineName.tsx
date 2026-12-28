// The name of a machine: a click on it, or on its pencil, turns it into a field. Enter or a click elsewhere keeps the name, Escape leaves it as it was.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { nameMachine } from '@/app/commands';
import { inView, nameInView, several } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import { MACHINE_NAME_MAX } from '@/worker/game/machineKinds';

interface NameProps {
  id: number;
  name: string;
}

/** The field. It goes away by itself (`done`) once the player has answered. */
function NameField({ id, name, done }: NameProps & { done: () => void }): JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null),
    // (leaving the field keeps the name; Escape leaves it too, so it says first that there is nothing to keep)
    givenRef = useRef(false);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  const leave = (text: string): void => {
    const next = text.trim();
    if (!givenRef.current && next !== '' && next !== name) {
      nameMachine(id, next);
    }
    givenRef.current = true;
    done();
  };
  return (
    <input
      ref={inputRef}
      class="mn-field"
      type="text"
      defaultValue={name}
      maxLength={MACHINE_NAME_MAX}
      aria-label={`New name of ${name}`}
      onBlur={(e) => {
        leave(e.currentTarget.value);
      }}
      onKeyDown={(e) => {
        // (the letters are keys of the view, and Escape would close the panel)
        e.stopPropagation();
        if (e.key === 'Enter') {
          leave(e.currentTarget.value);
        } else if (e.key === 'Escape') {
          givenRef.current = true;
          done();
        }
      }}
    />
  );
}

/** Takes the font and the colour of the place that it stands in. */
export function MachineName({ id, name }: NameProps): JSX.Element {
  const [edits, setEdits] = useState(false);
  return edits ? (
    <NameField
      id={id}
      name={name}
      done={() => {
        setEdits(false);
      }}
    />
  ) : (
    <button
      type="button"
      class="mn-name"
      data-cue="ui_click"
      title={`${name}: click to give it a name`}
      aria-label={`${name}. Give it a new name`}
      onClick={() => {
        setEdits(true);
      }}
    >
      <span>{name}</span>
      <Icon name="pencil" size={12} />
    </button>
  );
}

/** The title of a panel about the machine in view: its name, from the second machine on. */
export const MachineTitle = (): JSX.Element =>
  several.value ? <MachineName key={inView.value} id={inView.value} name={nameInView.value} /> : <span>Machine</span>;

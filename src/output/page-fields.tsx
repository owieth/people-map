'use client';

import { Checkbox } from '@base-ui/react/checkbox';
import { CheckboxGroup } from '@base-ui/react/checkbox-group';
import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Check } from 'lucide-react';
import { useId } from 'react';
import {
  DETAIL_KEYS,
  type DetailKey,
  ORIENTATIONS,
  type PageSettings,
  PAPERS,
} from '@/model';
import { ORIENTATION_NAMES, PAPER_NAMES } from './page-names';

const DETAIL_NAMES: Readonly<Record<DetailKey, string>> = {
  nickname: 'Nickname',
  job: 'Job',
  workplace: 'Workplace',
  location: 'Location',
  birthday: 'Birthday',
  groups: 'Other groups',
};

export interface PageFieldsProps {
  readonly page: PageSettings;
  readonly onPageChange: (changes: Partial<PageSettings>) => void;
}

export function PageFields({ page, onPageChange }: PageFieldsProps) {
  const detailsId = useId();
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-x-4">
        <Choice
          label="Paper"
          options={PAPERS}
          names={PAPER_NAMES}
          value={page.paper}
          onChange={paper => onPageChange({ paper })}
        />
        <Choice
          label="Orientation"
          options={ORIENTATIONS}
          names={ORIENTATION_NAMES}
          value={page.orientation}
          onChange={orientation => onPageChange({ orientation })}
        />
      </div>
      <CheckboxGroup
        aria-labelledby={detailsId}
        value={[...page.visibleDetails]}
        onValueChange={checked => {
          const next = new Set(checked);
          onPageChange({
            visibleDetails: DETAIL_KEYS.filter(key => next.has(key)),
          });
        }}
      >
        <div id={detailsId} className="text-sm font-semibold">
          Details on the cards
        </div>
        <div className="mt-1 grid grid-cols-2 gap-x-4">
          {DETAIL_KEYS.map(key => (
            <label
              key={key}
              className="flex h-9 items-center gap-2.5 pointer-coarse:h-11"
            >
              <Checkbox.Root
                value={key}
                className="flex size-5 shrink-0 items-center justify-center rounded-sm border border-ink-muted bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-checked:border-accent data-checked:bg-accent data-checked:text-on-accent"
              >
                <Checkbox.Indicator>
                  <Check aria-hidden className="size-4" />
                </Checkbox.Indicator>
              </Checkbox.Root>
              {DETAIL_NAMES[key]}
            </label>
          ))}
        </div>
      </CheckboxGroup>
    </div>
  );
}

interface ChoiceProps<Option extends string> {
  readonly label: string;
  readonly options: readonly Option[];
  readonly names: Readonly<Record<Option, string>>;
  readonly value: Option;
  readonly onChange: (option: Option) => void;
}

function Choice<Option extends string>({
  label,
  options,
  names,
  value,
  onChange,
}: ChoiceProps<Option>) {
  const labelId = useId();
  return (
    <RadioGroup
      aria-labelledby={labelId}
      value={value}
      onValueChange={option => onChange(option)}
    >
      <div id={labelId} className="text-sm font-semibold">
        {label}
      </div>
      <div className="mt-1 flex flex-col">
        {options.map(option => (
          <label
            key={option}
            className="flex h-9 items-center gap-2.5 pointer-coarse:h-11"
          >
            <Radio.Root
              value={option}
              className="flex size-5 shrink-0 items-center justify-center rounded-full border border-ink-muted bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-checked:border-accent data-checked:bg-accent"
            >
              <Radio.Indicator className="size-2 rounded-full bg-on-accent" />
            </Radio.Root>
            {names[option]}
          </label>
        ))}
      </div>
    </RadioGroup>
  );
}

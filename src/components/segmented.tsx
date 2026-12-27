type Choice = { value: string; label: string };

type Selection =
  | { value: string; defaultValue?: never }
  | { value?: never; defaultValue?: string };

export function Segmented({
  legend,
  name,
  options,
  value,
  defaultValue,
  onChange,
  disabled,
}: {
  legend: string;
  name: string;
  options: Choice[];
  onChange?: (value: string) => void;
  disabled?: boolean;
} & Selection) {
  return (
    <fieldset disabled={disabled} className="group">
      <legend className="mb-1.5 font-bold">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-control border-[1.5px] border-muted bg-card px-2 py-1.5 text-center text-[0.9375rem] leading-[1.15] font-semibold transition-colors duration-[120ms] group-disabled:cursor-default group-disabled:border-line group-disabled:text-muted not-group-disabled:hover:bg-tint has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary not-group-disabled:has-checked:hover:bg-primary group-disabled:has-checked:bg-tint-strong group-disabled:has-checked:text-muted has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus motion-reduce:transition-none forced-colors:has-checked:border-4"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === undefined ? undefined : option.value === value}
              defaultChecked={
                value === undefined ? option.value === defaultValue : undefined
              }
              onChange={() => onChange?.(option.value)}
              className="absolute inset-0 cursor-[inherit] opacity-0"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

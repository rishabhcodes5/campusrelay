interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  id?: string;
  compact?: boolean;
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  id,
  compact = false,
}: ToggleSwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`group inline-flex cursor-pointer items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4A3A] ${
        compact ? 'py-0.5' : 'py-1'
      }`}
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex shrink-0 items-center rounded-full border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          compact ? 'h-5 w-9' : 'h-6 w-11'
        } ${
          checked
            ? 'border-[#23382C] bg-[#2F4A3A] shadow-[inset_0_1px_3px_rgba(16,28,22,0.35)]'
            : 'border-[#C7B9A5] bg-[#E8DFD1] shadow-[inset_0_1px_3px_rgba(43,36,30,0.14)] group-hover:border-[#A89882]'
        }`}
      >
        <span
          className={`inline-block rounded-full bg-[#FCF9F4] shadow-[0_1px_3px_rgba(43,36,30,0.28),0_2px_0_rgba(43,36,30,0.08)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            compact ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'
          } ${
            checked
              ? compact
                ? 'translate-x-[17px]'
                : 'translate-x-[21px]'
              : 'translate-x-[2px]'
          }`}
        />
      </span>
      <span className="flex flex-col">
        <span
          className={`font-medium transition-colors ${
            compact ? 'text-xs' : 'text-sm'
          } ${checked ? 'text-[#2B241E]' : 'text-[#65594E] group-hover:text-[#2B241E]'}`}
        >
          {label}
        </span>
        {description && (
          <span className="text-[11px] leading-snug text-[#86786A]">{description}</span>
        )}
      </span>
    </button>
  );
}

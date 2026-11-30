"use client";
// Choix entre quelques options : un curseur de lumière glisse jusqu'à l'option choisie.

export type SegOption<T> = { value: T; label: string; color: string; on: string };

export function Segmented<T>({
  options,
  value,
  onChange,
  label,
  disabled = false,
  className = "",
}: {
  options: SegOption<T>[];
  value: T;
  onChange: (value: T, e: React.MouseEvent) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const index = options.findIndex((o) => o.value === value);
  const active = index >= 0 ? options[index] : null;
  return (
    <div className={`seg ${className}`} role="group" aria-label={label}>
      <span
        className="seg-thumb"
        aria-hidden
        style={{
          width: `${100 / options.length}%`,
          transform: `translateX(${Math.max(0, index) * 100}%)`,
          opacity: active ? 1 : 0,
          ["--c" as string]: active?.color ?? "transparent",
        }}
      />
      {options.map((o) => (
        <button
          key={o.label}
          type="button"
          disabled={disabled}
          aria-pressed={o.value === value}
          onClick={(e) => onChange(o.value, e)}
          style={{ ["--on" as string]: o.on }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

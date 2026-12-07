import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  name?: string;
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}

export function Segmented<T extends string>({ label, value, options, onChange, className = '' }: SegmentedProps<T>) {
  const track = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const element = track.current;
    if (!element) return;
    const measure = () => {
      const active = element.querySelector<HTMLElement>('[aria-pressed="true"]');
      setPill(active ? { x: active.offsetLeft, w: active.offsetWidth } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [value, options.length]);

  return (
    <div role="group" aria-label={label} className={`well no-scrollbar overflow-x-auto rounded-full p-1 ${className}`}>
      <div ref={track} className="relative flex w-max min-w-full">
        {pill && <span aria-hidden="true" className="absolute inset-y-0 left-0 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.08),0_6px_16px_-10px_rgb(0_0_0/0.35)] transition-[transform,width] duration-500 ease-expo" style={{ width: pill.w, transform: `translateX(${pill.x}px)` }} />}
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={option.value === value} aria-label={option.name} onClick={() => onChange(option.value)}
            className={`relative z-10 inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors duration-300 ${option.value === value ? 'text-ink' : 'text-muted hover:text-ink'}`}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

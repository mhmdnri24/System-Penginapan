type Props = {
  d: string;
  className?: string;
  strokeWidth?: number;
};

export function Icon({ d, className = "w-4 h-4", strokeWidth = 2 }: Props) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

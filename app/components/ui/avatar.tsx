import { cn } from "../../lib/cn";

const gradients = [
  "from-amber-200 to-rose-300",
  "from-sky-200 to-stone-300",
  "from-orange-200 to-amber-300",
  "from-emerald-200 to-teal-300",
];

const sizes = {
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-sm",
  lg: "w-12 h-12 text-base",
} as const;

type Props = {
  name: string;
  src?: string;
  size?: keyof typeof sizes;
  className?: string;
};

export function Avatar({ name, src, size = "md", className }: Props) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const hash = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);

  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full ring-2 ring-sage font-semibold text-stone-700 shadow",
        "bg-linear-to-br",
        gradients[hash % gradients.length],
        sizes[size],
        className,
      )}
      title={name}
    >
      {src ? <img src={src} alt={name} className="h-full w-full object-cover" /> : initials}
    </span>
  );
}

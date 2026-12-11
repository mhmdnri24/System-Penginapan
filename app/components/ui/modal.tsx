import { useEffect, useId, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { icons } from "../../lib/icons";
import { Icon } from "../icon";
import { Button } from "./button";

const sizes = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
} as const;

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof sizes;
  align?: "left" | "center";
  closeOnBackdrop?: boolean;
};

export function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  children,
  footer,
  size = "md",
  align = "left",
  closeOnBackdrop = true,
}: ModalProps) {
  const titleId = useId();
  const center = align === "center";

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="absolute inset-0 bg-stone-900/30 backdrop-blur-xs"
        onClick={closeOnBackdrop ? onClose : undefined}
      />
      <div
        className={cn(
          "raised relative max-h-[90vh] w-full overflow-y-auto rounded-3xl p-6",
          sizes[size],
        )}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute right-4 top-4 text-stone-500 hover:text-stone-800"
        >
          <Icon className="w-5 h-5" d={icons.close} />
        </button>

        <div className={cn("mb-4", center && "text-center")}>
          {icon && <div className={cn("mb-2", center && "grid place-items-center")}>{icon}</div>}
          <h2 id={titleId} className="pr-6 text-lg font-bold">
            {title}
          </h2>
          {description && <p className="mt-1 text-xs text-stone-600">{description}</p>}
        </div>

        {children}

        {footer && <div className={cn("mt-6 flex gap-3", !center && "justify-end")}>{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Confirm dialog (Cancel / Confirm) ---------- */
type ConfirmProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  tone?: "primary" | "danger";
  loading?: boolean;
  iconPath?: string;
};

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = "Konfirmasi",
  cancelText = "Batal",
  tone = "primary",
  loading = false,
  iconPath,
}: ConfirmProps) {
  const danger = tone === "danger";
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      align="center"
      title={title}
      description={description}
      icon={
        <Icon
          className={cn("w-12 h-12", danger ? "text-red-500" : "text-brand")}
          strokeWidth={1.6}
          d={iconPath ?? (danger ? icons.alert : icons.calendarCheck)}
        />
      }
      footer={
        <>
          <Button variant="secondary" className="flex-1 rounded-full" onClick={onClose}>
            {cancelText}
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            className="flex-1 rounded-full"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmText}
          </Button>
        </>
      }
    />
  );
}

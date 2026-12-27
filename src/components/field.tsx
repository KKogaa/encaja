import type { ComponentProps, ReactNode } from "react";

const control =
  "min-h-12 rounded-control border-[1.5px] border-muted bg-card px-3.5 py-2.5 text-foreground aria-invalid:border-2 aria-invalid:border-danger";

export function invalid(errorId: string, error: unknown, hintId?: string) {
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby":
      [hintId, error ? errorId : undefined].filter(Boolean).join(" ") ||
      undefined,
  };
}

export function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} role="alert" className="font-semibold text-danger">
      {error}
    </p>
  );
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input {...props} className={`${control} text-base ${className}`} />;
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select {...props} className={`${control} text-base ${className}`} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return (
    <textarea {...props} className={`${control} min-h-37.5 w-full text-lg`} />
  );
}

export function Label(props: ComponentProps<"label">) {
  return <label {...props} className="block font-bold" />;
}

export function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">{children}</div>
      <FieldError id={`${id}-error`} error={error} />
    </div>
  );
}

export function Hint({ className = "", ...props }: ComponentProps<"p">) {
  return <p {...props} className={`text-sm text-muted ${className}`} />;
}

export function CheckRow({
  children,
  ...props
}: Omit<ComponentProps<"input">, "type" | "className">) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3">
      <input {...props} type="checkbox" className="size-5 shrink-0" />
      {children}
    </label>
  );
}

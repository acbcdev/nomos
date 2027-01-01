import { useEffect, useRef, type ReactNode } from "react";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="text-[0.8125rem] text-destructive">
      {children}
    </p>
  ) : null;
}

export function TextField({
  id,
  label,
  value,
  onChange,
  ...input
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  inputMode?: "email";
  autoComplete?: string;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} {...input} />
    </Field>
  );
}

/** Six digits; `onDone` fires with the sixth. */
export function Digits({
  id,
  label,
  value,
  onChange,
  onDone,
  hideLabel,
  secret,
  disabled,
  autoFocus = true,
  autoComplete = "off",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  onDone?: (value: string) => void;
  hideLabel?: boolean;
  secret?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  autoComplete?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  // Disabling drops the focus: after a wrong code, type again without tapping the field.
  useEffect(() => {
    if (autoFocus && !disabled) input.current?.focus();
  }, [autoFocus, disabled]);
  return (
    <Field>
      <FieldLabel htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </FieldLabel>
      <Input
        ref={input}
        id={id}
        type={secret ? "password" : "text"}
        inputMode="numeric"
        autoComplete={autoComplete}
        disabled={disabled}
        className="h-14 text-center text-[1.75rem] tracking-[0.5em] tabular-nums"
        value={value}
        onChange={(event) => {
          // No maxLength: it would cut a code pasted as «123 456».
          const next = event.target.value.replace(/\D/g, "").slice(0, 6);
          onChange(next);
          if (next.length === 6) onDone?.(next);
        }}
      />
    </Field>
  );
}

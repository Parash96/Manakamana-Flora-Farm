import { useId, type ReactNode } from "react";
import { input, label as labelCls } from "./ui";

export function Field({
  label,
  value,
  onChange,
  hint,
  type = "text",
  multiline,
  inputMode,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: ReactNode;
  type?: string;
  multiline?: boolean;
  inputMode?: "text" | "numeric" | "tel" | "email";
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelCls}>{label}</label>
      {multiline ? (
        <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={3} className={input} placeholder={placeholder} />
      ) : (
        <input id={id} type={type} inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} className={input} placeholder={placeholder} />
      )}
      {hint && <p className="mt-1 text-sm text-base/65">{hint}</p>}
    </div>
  );
}

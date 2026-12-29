"use client";

import { useState } from "react";

type Props = {
  name: string;
  label?: string;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
};

export function PasswordField({ name, label, placeholder, autoComplete, required = true, minLength = 8 }: Props) {
  const [visible, setVisible] = useState(false);
  return <label className="password-field">
    {label && <span className="muted">{label}</span>}
    <span className="password-control">
      <input
        className="input"
        type={visible ? "text" : "password"}
        name={name}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
      />
      <button
        className="password-eye"
        type="button"
        aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
        aria-pressed={visible}
        onClick={() => setVisible(value => !value)}
      >
        {visible ? (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 9 5.1 9 7a9.8 9.8 0 01-3.1 4.5M6.2 6.2C4.2 7.6 3 9.7 3 12c0 1.9 3.8 7 9 7 1.1 0 2.1-.2 3-.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.2-7 9-7 9 7 9 7-3.2 7-9 7-9-7-9-7z" fill="none" stroke="currentColor" strokeWidth="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8"/></svg>
        )}
      </button>
    </span>
  </label>;
}

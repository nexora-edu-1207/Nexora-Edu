'use client';

import React, { useEffect, useRef } from 'react';

interface OtpPinInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  length?: number;
  disabled?: boolean;
  idPrefix?: string;
  autoFocus?: boolean;
}

/**
 * Interactive segmented OTP digit input supporting paste, auto-advance, and arrow navigation.
 */
export function OtpPinInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  idPrefix = 'otp-digit',
  autoFocus = false,
}: OtpPinInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] || '');

  useEffect(() => {
    if (!autoFocus || disabled) return;
    const timer = setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 120);
    return () => clearTimeout(timer);
  }, [autoFocus, disabled]);

  const focusIndex = (idx: number) => {
    const target = inputRefs.current[Math.max(0, Math.min(length - 1, idx))];
    if (target) {
      target.focus();
      target.select();
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const nextDigits = [...digits];
      nextDigits[index] = '';
      onChange(nextDigits.join(''));
      return;
    }

    // Handle multi-character paste/autofill into any slot
    if (cleaned.length > 1) {
      const merged = (value.slice(0, index) + cleaned).slice(0, length);
      onChange(merged);
      focusIndex(Math.min(index + cleaned.length, length - 1));
      return;
    }

    const nextDigits = [...digits];
    nextDigits[index] = cleaned;
    onChange(nextDigits.join(''));
    if (index < length - 1) {
      focusIndex(index + 1);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        e.preventDefault();
        const nextDigits = [...digits];
        nextDigits[index - 1] = '';
        onChange(nextDigits.join(''));
        focusIndex(index - 1);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusIndex(index - 1);
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      focusIndex(index + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    focusIndex(Math.min(pasted.length, length - 1));
  };

  return (
    <div className="grid grid-cols-6 gap-2 sm:gap-2.5" role="group" aria-label="6-digit verification code">
      {digits.map((digit, index) => {
        const isFilled = Boolean(digit);
        return (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            id={`${idPrefix}-${index}`}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            maxLength={length}
            disabled={disabled}
            value={digit}
            onChange={(e) => handleDigitChange(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={handlePaste}
            aria-label={`Digit ${index + 1} of ${length}`}
            className={`h-12 sm:h-14 w-full rounded-xl text-center font-mono text-lg sm:text-xl font-extrabold tabular-nums transition-all outline-none ${
              isFilled
                ? 'bg-forest-850 border border-cloud/70 text-cloud shadow-[0_0_0_1px_rgba(244,247,245,0.2)]'
                : 'bg-forest-950 border border-forest-700 text-foreground hover:border-forest-500'
            } focus:border-cloud focus:bg-forest-850 focus:shadow-[0_0_0_2px_rgba(244,247,245,0.18)] disabled:opacity-50`}
          />
        );
      })}
    </div>
  );
}

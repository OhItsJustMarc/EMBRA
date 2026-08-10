import { useEffect, useRef, useState } from 'react';

interface SettingsPopoverProps {
  readonly children: React.ReactNode;
}

/**
 * Anchored presentation container for existing persisted preferences.
 *
 * It deliberately owns no preference or simulation state: callers retain the
 * existing state hooks and command paths while this component handles only the
 * accessible disclosure behavior.
 */
export function SettingsPopover({ children }: SettingsPopoverProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent): void => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setIsOpen(false);
      buttonRef.current?.focus();
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    containerRef.current?.querySelector<HTMLSelectElement>('select')?.focus();

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div className="settings-popover" ref={containerRef}>
      <button
        ref={buttonRef}
        className="settings-popover__toggle"
        type="button"
        data-primary-target
        aria-label="Settings"
        aria-controls="settings-popover-panel"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M10.2 3.7h3.6l.6 2.1c.6.2 1.1.5 1.6.9l2.1-.6 1.8 3.1-1.5 1.5v1.8l1.5 1.5-1.8 3.1-2.1-.6c-.5.4-1 .7-1.6.9l-.6 2.1h-3.6l-.6-2.1c-.6-.2-1.1-.5-1.6-.9l-2.1.6-1.8-3.1 1.5-1.5v-1.8L4.3 9.2l1.8-3.1 2.1.6c.5-.4 1-.7 1.6-.9l.4-2.1Zm1.8 5a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z" />
        </svg>
        <span>Settings</span>
      </button>
      {isOpen && (
        <section
          className="settings-popover__panel"
          id="settings-popover-panel"
          role="dialog"
          aria-label="Display and interaction settings"
        >
          <p className="technical-label">Session settings</p>
          <div className="settings-popover__preferences">{children}</div>
        </section>
      )}
    </div>
  );
}

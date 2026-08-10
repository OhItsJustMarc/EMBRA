interface PreferenceControlProps {
  readonly label: string;
  readonly htmlFor: string;
  readonly className?: string;
  readonly children: React.ReactNode;
}

/**
 * Shared field anatomy for persisted HMI display preferences.
 *
 * The component intentionally owns presentation only. Preference values and
 * persistence remain in the existing application preference hooks.
 */
export function PreferenceControl({
  label,
  htmlFor,
  className,
  children,
}: PreferenceControlProps): React.JSX.Element {
  return (
    <div className={`preference-control${className === undefined ? '' : ` ${className}`}`}>
      <label className="preference-control__label technical-label" htmlFor={htmlFor}>
        {label}
      </label>
      <div className="preference-control__field">{children}</div>
    </div>
  );
}

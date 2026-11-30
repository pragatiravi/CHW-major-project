import { useId } from 'react';
import { X, AlertCircle, Inbox } from 'lucide-react';

/**
 * Shared UI Primitives — backed by the single CSS token layer in src/index.css.
 * Every interactive control enforces >= 48px tap targets and visible focus rings.
 */

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...props
}) {
  const variantClass =
    variant === 'secondary'
      ? 'btn-secondary'
      : variant === 'danger'
        ? 'btn-danger'
        : variant === 'ghost'
          ? 'btn-ghost'
          : 'btn-primary';
  const sizeClass = size === 'lg' ? 'btn-lg' : size === 'sm' ? 'btn-sm' : '';
  return (
    <button
      type={type}
      className={`btn ${variantClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  id,
  label,
  icon: Icon,
  trailing,
  error,
  hint,
  className = '',
  wrapperClassName = '',
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const hasIcon = Boolean(Icon);
  const hasTrailing = Boolean(trailing);

  return (
    <div className={`ui-field ${wrapperClassName}`.trim()}>
      {label && (
        <label htmlFor={inputId} className="form-label">
          {label}
        </label>
      )}
      <div className={hasIcon ? 'input-with-icon' : 'ui-input-wrap'}>
        {Icon && <Icon size={18} className="input-icon" aria-hidden="true" />}
        <input
          id={inputId}
          className={`form-input ${hasTrailing ? 'has-trailing' : ''} ${error ? 'is-error' : ''} ${className}`.trim()}
          aria-invalid={error ? 'true' : undefined}
          {...props}
        />
        {trailing && <div className="input-trailing-slot">{trailing}</div>}
      </div>
      {error && (
        <p className="ui-field-error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {!error && hint && <p className="ui-field-hint">{hint}</p>}
    </div>
  );
}

export function Select({ id, label, error, className = '', children, ...props }) {
  const generatedId = useId();
  const selectId = id || generatedId;
  return (
    <div className="ui-field">
      {label && (
        <label htmlFor={selectId} className="form-label">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`form-input ui-select ${error ? 'is-error' : ''} ${className}`.trim()}
        aria-invalid={error ? 'true' : undefined}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p className="ui-field-error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export function Textarea({ id, label, error, className = '', ...props }) {
  const generatedId = useId();
  const textareaId = id || generatedId;
  return (
    <div className="ui-field">
      {label && (
        <label htmlFor={textareaId} className="form-label">
          {label}
        </label>
      )}
      <textarea
        id={textareaId}
        className={`form-input ui-textarea ${error ? 'is-error' : ''} ${className}`.trim()}
        aria-invalid={error ? 'true' : undefined}
        {...props}
      />
      {error && (
        <p className="ui-field-error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export function SegmentedControl({ options = [], value, onChange, ariaLabel, className = '' }) {
  return (
    <div className={`auth-segmented-control ${className}`.trim()} role="tablist" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={`auth-segmented-option ${active ? 'is-active' : ''}`}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function Card({ className = '', children, ...props }) {
  return (
    <div className={`card-box ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function Badge({ tone = 'neutral', className = '', children }) {
  const toneClass = `ui-badge ui-badge-${tone}`;
  return <span className={`${toneClass} ${className}`.trim()}>{children}</span>;
}

export function Modal({ open = true, onClose, title, subtitle, footer, closeLabel = 'Close', className = '', children }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className={`modal-dialog ${className}`.trim()}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {(title || onClose) && (
          <div className="modal-header">
            <div className="min-w-0">
              {title && <h3 className="text-base font-bold text-slate-900">{title}</h3>}
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
            {onClose && (
              <button type="button" className="close-btn" onClick={onClose} aria-label={closeLabel}>
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function Table({ className = '', children }) {
  return (
    <div className="table-responsive">
      <table className={`custom-table ${className}`.trim()}>{children}</table>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className = '' }) {
  return (
    <div className={`ui-empty-state ${className}`.trim()}>
      <div className="ui-empty-icon" aria-hidden="true">
        <Icon size={28} />
      </div>
      {title && <h4 className="ui-empty-title">{title}</h4>}
      {description && <p className="ui-empty-desc">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, retryLabel = 'Retry', className = '' }) {
  return (
    <div className={`ui-error-state ${className}`.trim()} role="alert">
      <AlertCircle size={24} className="text-rose-600 shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-rose-800">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

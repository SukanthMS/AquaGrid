export const FormSection = ({ title, description, children, className = '' }) => (
  <div className={`space-y-3 border-t border-slate-100 pt-4 first:border-t-0 first:pt-0 dark:border-slate-800 ${className}`}>
    {(title || description) && (
      <div>
        {title && (
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </h4>
        )}
        {description && (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
        )}
      </div>
    )}
    {children}
  </div>
);

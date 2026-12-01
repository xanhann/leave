import { ReactNode } from "react";

interface FormSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export function FormSection({ title, description, children }: FormSectionProps) {
  return (
    <section className="border-t border-slate-200 pt-6 first:border-t-0 first:pt-0">
      <div className="mb-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <span aria-hidden="true" className="h-4 w-1 rounded-full bg-brand-primary" />
          {title}
        </h2>
        {description && <p className="mt-1 pl-3 text-sm text-slate-500">{description}</p>}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

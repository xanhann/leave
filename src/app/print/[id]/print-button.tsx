interface Props {
  id: string;
}

export function PrintButton({ id }: Props) {
  return (
    <a
      href={`/api/pdf/${id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="rounded-md bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-brand-mid"
    >
      Download PDF
    </a>
  );
}

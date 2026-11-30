export function UploadField({ label, name, accept, disabled, required = true }: {
  label: string;
  name: string;
  accept: string;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <label className="grid w-full min-w-0 gap-1 text-sm font-semibold sm:w-auto">
      <span>{label}</span>
      <input type="file" name={name} accept={accept} required={required} disabled={disabled}
        className="block min-h-11 w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white p-2
          file:mr-2 file:rounded-md file:border-0 file:bg-blue-50 file:px-2 file:py-1 file:font-semibold file:text-blue-900" />
    </label>
  );
}

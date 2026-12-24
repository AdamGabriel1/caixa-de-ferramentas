import { useState } from 'react';

interface Props {
  label: string;
  hint: string;
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}

export function FileDrop({ label, hint, accept, multiple = false, disabled = false, onFiles }: Props) {
  const [over, setOver] = useState(false);

  function receive(list: FileList | null) {
    const files = [...(list ?? [])];
    if (files.length && !disabled) onFiles(multiple ? files : files.slice(0, 1));
  }

  return (
    <label
      className="drop"
      data-over={over || undefined}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        receive(event.dataTransfer.files);
      }}
    >
      <input
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          receive(event.target.files);
          event.target.value = ''; // permite escolher o mesmo arquivo de novo
        }}
      />
      <strong>{label}</strong>
      <span className="note">{hint}</span>
    </label>
  );
}

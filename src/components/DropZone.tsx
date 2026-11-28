import { useCallback, useRef, useState } from 'react';

interface Props {
  onFiles: (files: File[]) => void;
  error: string | null;
  busy: boolean;
}

export function DropZone({ onFiles, error, busy }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const pick = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      onFiles(Array.from(files).slice(0, 2));
    },
    [onFiles],
  );

  return (
    <div className="dropzone-wrap">
      <div
        className={`dropzone${dragging ? ' is-dragging' : ''}${busy ? ' is-busy' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          pick(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
      >
        <div className="dropzone-icon">XLSX</div>
        <h1>載入出庫表檔案</h1>
        <p>把 1 或 2 個 .xlsx 檔案拖放到這裡，或點擊選擇檔案</p>
        <p className="muted">一次拖入兩個檔案會分別載入為檔案 ① 與檔案 ②，可互相對照</p>
        <p className="muted">檔案只會在你的瀏覽器內處理，不會上傳到任何伺服器</p>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          multiple
          hidden
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {error ? <div className="alert error">{error}</div> : null}
    </div>
  );
}
import type React from 'react';
import { useCallback, useState } from 'react';

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export interface FileDropHandlers {
  isDragging: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  importFile: (file: File) => Promise<void>;
}

export function useFileDrop(
  onFileLoaded: (fileName: string, text: string) => void,
  onError: (message: string) => void
): FileDropHandlers {
  const [isDragging, setIsDragging] = useState(false);

  const importFile = useCallback(
    async (file: File) => {
      if (file.size > MAX_IMPORT_BYTES) {
        onError('File is too large (max 2 MB for direct editor import).');
        return;
      }
      try {
        const text = await file.text();
        if (text.includes('\u0000')) {
          onError('Binary files are not supported. Drop a text or code file.');
          return;
        }
        onFileLoaded(file.name, text);
      } catch {
        onError('Could not read the selected file.');
      }
    },
    [onFileLoaded, onError]
  );

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void importFile(file);
    },
    [importFile]
  );

  return { isDragging, onDragOver, onDragLeave, onDrop, importFile };
}

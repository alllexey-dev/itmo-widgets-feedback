import { FileInput } from '@astryxdesign/core/FileInput';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Item } from '@astryxdesign/core/Item';
import { List } from '@astryxdesign/core/List';
import { VStack } from '@astryxdesign/core/Stack';
import { Image, Video, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { IconTile } from '../shared/IconTile';
import { fileSize, hasPreview, isVideo } from '../lib/files';

// A stable key per picked file: the same file may be added twice, and names repeat.
const keys = new WeakMap<File, number>();
let nextKey = 0;
const keyOf = (file: File) => {
  if (!keys.has(file)) keys.set(file, nextKey++);
  return keys.get(file);
};

/** A picked file as a row: a preview of an image, its name and size, and a button to remove it. */
function FileRow({ file, onRemove }: { file: File; onRemove: () => void }) {
  // Created and released by the same effect, so a remount (StrictMode) never shows a released URL.
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!hasPreview(file)) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => {
      URL.revokeObjectURL(url);
      setPreview('');
    };
  }, [file]);
  return (
    <Item
      as="li"
      label={file.name}
      description={fileSize(file.size)}
      startContent={
        preview ? (
          <img className="fb-file-thumb" src={preview} alt="" />
        ) : (
          <IconTile icon={isVideo(file) ? Video : Image} />
        )
      }
      endContent={<IconButton label={`Убрать ${file.name}`} variant="ghost" size="sm" icon={<X size={16} />} onClick={onRemove} />}
    />
  );
}

/**
 * The attachments: a drop zone that also opens the system dialog, and the picked files as rows. The form
 * checks the limits (`addFiles`) and passes the problem, or the server's verdict, as `error`. Pasting
 * into the form adds files too (`FeedbackForm`).
 */
export function FileField({
  files,
  accept,
  description,
  error,
  isDisabled,
  onAdd,
  onRemove,
}: {
  files: File[];
  accept: string;
  description: string;
  error: string;
  isDisabled: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (file: File) => void;
}) {
  return (
    <VStack gap={2}>
      <FileInput
        label="Скриншоты и видео"
        mode="dropzone"
        isMultiple
        isOptional
        accept={accept}
        description={description}
        placeholder="Добавить скриншоты или видео"
        // The list below shows the picked files; the zone only adds to it.
        value={[]}
        onChange={(picked) => {
          if (picked) onAdd(Array.isArray(picked) ? picked : [picked]);
        }}
        status={error ? { type: 'error', message: error } : undefined}
        isDisabled={isDisabled}
      />
      {files.length > 0 ? (
        <List density="compact" edge="flush" aria-label="Приложенные файлы">
          {files.map((file) => (
            <FileRow key={keyOf(file)} file={file} onRemove={() => onRemove(file)} />
          ))}
        </List>
      ) : null}
    </VStack>
  );
}

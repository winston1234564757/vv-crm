"use client";

import {
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type SetStateAction,
} from "react";
import { cn } from "@/lib/utils/cn";
import { Camera, Loader2, X } from "lucide-react";
import {
  intakePhotoLimit,
  photoEndpoint,
  type IntakeKind,
} from "@/lib/intake-photo";

export function IntakePhotos({
  kind,
  photoUrls,
  setPhotoUrls,
  isUploadingPhotos,
  setIsUploadingPhotos,
}: {
  kind: IntakeKind;
  photoUrls: string[];
  setPhotoUrls: Dispatch<SetStateAction<string[]>>;
  isUploadingPhotos: boolean;
  setIsUploadingPhotos: (uploading: boolean) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  async function handlePhotoFilesChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (isUploadingPhotos || files.length === 0) return;

    setPhotoUploadError(null);
    const remainingSlots = intakePhotoLimit - photoUrls.length;
    if (remainingSlots <= 0) {
      setPhotoUploadError(`Можна додати максимум ${intakePhotoLimit} фото`);
      return;
    }

    const filesToUpload = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      setPhotoUploadError(
        `Можна додати максимум ${intakePhotoLimit} фото — завантажуємо перші ${remainingSlots}.`,
      );
    }

    setIsUploadingPhotos(true);
    const uploaded: string[] = [];

    try {
      for (const file of filesToUpload) {
        if (file.size > 8 * 1024 * 1024) {
          setPhotoUploadError("Кожне фото має бути не більше 8 МБ");
          continue;
        }

        const formData = new FormData();
        formData.append("file", file);
        formData.append("kind", kind);

        const res = await fetch(photoEndpoint, {
          method: "POST",
          body: formData,
        });
        const data = (await res.json()) as { url?: string; error?: string };

        if (!res.ok || !data.url) {
          setPhotoUploadError(data.error ?? "Не вдалося завантажити фото");
          continue;
        }

        uploaded.push(data.url);
      }

      if (uploaded.length > 0) {
        setPhotoUrls((prev) =>
          [...prev, ...uploaded].slice(0, intakePhotoLimit),
        );
      }
    } catch {
      setPhotoUploadError("Помилка мережі під час завантаження фото");
    } finally {
      setIsUploadingPhotos(false);
    }
  }

  function handleRemovePhoto(urlToRemove: string) {
    setPhotoUploadError(null);
    setPhotoUrls((prev) => prev.filter((url) => url !== urlToRemove));
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">
          Фото пристрою (необов&apos;язково, до {intakePhotoLimit} шт.)
        </span>
        <span className="text-[11px] text-faint tabular-nums">
          {photoUrls.length} / {intakePhotoLimit}
        </span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        onChange={(e) => void handlePhotoFilesChange(e)}
        disabled={isUploadingPhotos}
        className="sr-only"
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {photoUrls.map((url, index) => (
          <div
            key={url}
            className="group relative aspect-square overflow-hidden rounded-[var(--radius-md)] border border-border bg-elevated"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={`Фото пристрою ${index + 1}`}
              className="h-full w-full object-cover"
            />
            <button
              type="button"
              onClick={() => handleRemovePhoto(url)}
              aria-label={`Видалити фото ${index + 1}`}
              className="absolute top-1.5 right-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-ink/75 text-surface transition-opacity hover:bg-danger"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}

        {photoUrls.length < intakePhotoLimit && (
          <button
            type="button"
            disabled={isUploadingPhotos}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              "flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-dashed border-border-strong bg-surface px-2 text-center text-xs text-muted transition-colors hover:border-accent hover:bg-accent-subtle/40 hover:text-ink disabled:cursor-wait disabled:opacity-60",
              photoUrls.length === 0 &&
                "col-span-2 aspect-auto py-5 sm:col-span-4",
            )}
          >
            {isUploadingPhotos ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
                <span className="text-[11px] font-medium">Завантаження...</span>
              </>
            ) : (
              <>
                <Camera className="h-5 w-5 text-accent" />
                <span className="font-medium text-ink">Додати фото</span>
                <span className="text-[11px] text-faint">
                  JPG, PNG, WebP · до 8 МБ
                </span>
              </>
            )}
          </button>
        )}
      </div>

      {photoUploadError && (
        <p className="text-xs text-danger">{photoUploadError}</p>
      )}
    </div>
  );
}

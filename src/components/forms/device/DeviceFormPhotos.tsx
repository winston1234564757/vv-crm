"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Dispatch, SetStateAction } from "react";

interface DeviceFormPhotosProps {
  photos: string[];
  setPhotos: Dispatch<SetStateAction<string[]>>;
  isUploading: boolean;
  setIsUploading: (busy: boolean) => void;
}

export function DeviceFormPhotos({ photos, setPhotos, isUploading, setIsUploading }: DeviceFormPhotosProps) {
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fallbackSvg =
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="%23888888" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>';

  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => f.size > 0);
    if (files.length === 0) return;

    setUploadError(null);
    setUploadStatus(null);
    setIsUploading(true);

    try {
      const supabase = createClient();
      const uploadedUrls: string[] = [];

      for (const file of files) {
        const rawExt = file.name.split(".").pop()?.toLowerCase() ?? "";
        const safeExt = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : "jpg";
        const filePath = `devices/${crypto.randomUUID()}.${safeExt}`;

        const { error: uploadErr } = await supabase.storage
          .from("crm_media")
          .upload(filePath, file, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadErr) {
          throw new Error(`Помилка завантаження ${file.name}: ${uploadErr.message}`);
        }

        const { data } = supabase.storage.from("crm_media").getPublicUrl(filePath);
        if (data?.publicUrl) {
          uploadedUrls.push(data.publicUrl);
        }
      }

      setPhotos((prev) => [...prev, ...uploadedUrls]);
      setUploadStatus(
        `Завантажено ${uploadedUrls.length} фото в оригінальній якості — натисніть «Зберегти»`,
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Не вдалося завантажити фото.",
      );
    } finally {
      setIsUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    setPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  return (
    <div className="space-y-4">
      <input type="hidden" name="photo_urls_json" value={JSON.stringify(photos)} />

      <div>
        <label className="mb-1.5 block text-xs font-medium text-text-secondary">
          Завантажити нові фотографії (оригінальна якість)
        </label>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*"
          disabled={isUploading}
          onChange={handleFilesChange}
          className="w-full text-sm text-text-primary file:mr-3 file:rounded-lg file:border-0 file:bg-violet file:px-3 file:py-2 file:text-xs file:font-medium file:text-white cursor-pointer hover:file:bg-violet-hover disabled:opacity-60"
        />

        {isUploading && (
          <p className="mt-2 text-xs font-medium text-accent-ink">
            Завантаження фотографій у хмару...
          </p>
        )}
        {uploadStatus && !uploadError && (
          <p className="mt-2 text-xs font-medium text-success">{uploadStatus}</p>
        )}
        {uploadError && (
          <p className="mt-2 text-xs font-medium text-danger">{uploadError}</p>
        )}

        {photos.length > 0 && (
          <div className="mt-4">
            <span className="text-xs font-medium text-text-secondary">
              Фотографії пристрою ({photos.length})
            </span>
            <div className="mt-2 flex gap-2.5 overflow-x-auto py-1">
              {photos.map((url, index) => (
                <div
                  key={`${url}-${index}`}
                  className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-warm-border/60 bg-warm-sidebar"
                >
                  <img
                    src={url}
                    alt={`Фото пристрою ${index + 1}`}
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = fallbackSvg;
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(index)}
                    aria-label={`Видалити фото ${index + 1}`}
                    className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-[11px] font-bold text-white transition-opacity hover:bg-danger cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default DeviceFormPhotos;

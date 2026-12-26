"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { storyKinds, storyImage } from "@/lib/shop-reviews";
import { saveReview } from "@/lib/actions/shop-reviews";
import type { ReviewRow } from "@/lib/data-reviews";

const categories = Object.entries(storyKinds).map(([value, label]) => ({
  value,
  label,
}));
function StoryEditor({ row }: { row?: ReviewRow }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  if (row?.revoked_at)
    return (
      <p className="border-b border-border py-3 text-sm text-muted">
        Згоду відкликано ·{" "}
        {new Date(row.revoked_at).toLocaleDateString("uk-UA")} ·{" "}
        {row.id.slice(0, 8)}
      </p>
    );
  return (
    <form
      ref={formRef}
      className="rounded-2xl border border-border bg-surface p-4 space-y-3 min-w-0"
      onChange={() => setChanged(true)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const submitter = (e.nativeEvent as SubmitEvent)
          .submitter as HTMLButtonElement | null;
        const action = submitter?.value || (row ? "update" : "create");
        if (
          action === "revoke" &&
          !window.confirm(
            "Відкликати згоду й закрити доступ до цієї сторіс? Для повторної публікації потрібна нова згода.",
          )
        )
          return;
        const form = new FormData(e.currentTarget);
        if (row) {
          form.set("id", row.id);
          form.set("version", String(row.version));
          if (action !== "update") {
            form.set("category", row.category);
            form.set("position", String(row.position));
            form.set("alt", row.alt);
            form.set("source", row.source ?? "");
          }
        }
        form.set("action", action);
        setError("");
        setBusy(true);
        try {
          const result = await saveReview(form);
          if (!result.success) {
            setError(result.error || "Не вдалося зберегти зміни");
            return;
          }
          if (!row) formRef.current?.reset();
          setChanged(false);
          router.refresh();
        } catch {
          setError(
            "Зв’язок перервався. Оновіть сторінку й перевірте стан відгуку.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="flex items-start gap-4">
        {row && (
          <a href={storyImage(row.id, true)} target="_blank" rel="noreferrer">
            <Image
              unoptimized
              src={storyImage(row.id, true)}
              alt={row.alt}
              width={76}
              height={135}
              className="rounded-lg object-contain bg-elevated"
            />
          </a>
        )}
        <div className="min-w-0">
          <h3 className="font-semibold">
            {row ? (row.visible ? "Опубліковано" : "Чернетка") : "Нова сторіс"}
          </h3>
          <p className="text-sm text-muted">
            {row
              ? "Згода зафіксована " +
                new Date(row.created_at).toLocaleDateString("uk-UA")
              : "Завантажте підготовлений вертикальний скриншот без імен, аватарів, контактів та приватного листування. Бажаний формат 9:16."}
          </p>
        </div>
      </div>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        {!row && (
          <Input
            label="Скриншот до 3 МБ"
            required
            type="file"
            name="file"
            accept="image/png,image/jpeg,image/webp"
          />
        )}
        <div className="grid grid-cols-2 gap-2">
          <Select
            label="Категорія"
            name="category"
            defaultValue={row?.category ?? "purchase"}
            options={categories}
          />
          <Input
            type="number"
            label="Позиція"
            required
            name="position"
            min={0}
            max={9999}
            defaultValue={row?.position ?? 0}
          />
        </div>
        <Textarea
          required
          label="Доступний опис відгуку"
          name="alt"
          rows={3}
          minLength={5}
          maxLength={700}
          defaultValue={row?.alt}
        />
        <Input
          label="Публічне джерело в Instagram (за згодою)"
          type="url"
          name="source"
          defaultValue={row?.source ?? ""}
          maxLength={180}
        />
        {!row && (
          <div className="space-y-2 text-sm">
            <label className="flex gap-2">
              <input required type="checkbox" name="consent" />Є згода автора на
              публікацію
            </label>
            <label className="flex gap-2">
              <input required type="checkbox" name="redacted" />
              Перевірено скриншот, опис та посилання. Приватні дані приховані
            </label>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            value={row ? "update" : "create"}
            size="sm"
            variant="secondary"
            disabled={!!row && !changed}
          >
            Зберегти чернетку
          </Button>
          {row && !row.visible && (
            <Button type="submit" value="publish" size="sm" disabled={changed}>
              Опублікувати
            </Button>
          )}
          {row?.visible && (
            <Button type="submit" value="hide" size="sm" formNoValidate>
              Приховати
            </Button>
          )}
          {row && (
            <Button
              type="submit"
              value="revoke"
              size="sm"
              variant="danger"
              formNoValidate
            >
              Відкликати згоду
            </Button>
          )}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
export function ReviewsTab({ rows }: { rows: ReviewRow[] | null }) {
  return rows === null ? (
    <p>Для сторіс потрібне оновлення бази даних.</p>
  ) : (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Відгуки зі сторіс</h2>
      <p className="text-sm text-muted">
        Спочатку збережіть чернетку й перевірте її. Менша позиція показується
        раніше. Зміна опису чи порядку знімає відгук із публікації до повторної
        перевірки.
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <StoryEditor />
        {rows.map((row) => (
          <StoryEditor row={row} key={row.id + ":" + row.version} />
        ))}
      </div>
    </section>
  );
}

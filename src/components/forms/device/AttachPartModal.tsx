"use client";

import { useState, useEffect } from "react";
import Modal from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import SearchSelect from "@/components/ui/SearchSelect";
import { createClient } from "@/lib/supabase/client";
import { attachPartToDevice } from "@/lib/actions/devices";
import { InlineError } from "@/components/ui/InlineError";
interface AttachPartModalProps {
  isOpen: boolean;
  onClose: () => void;
  deviceId: string;
}

export function AttachPartModal({ isOpen, onClose, deviceId }: AttachPartModalProps) {
  const [parts, setParts] = useState<{ id: string; label: string; subLabel: string; stock: number; cost: number }[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPartId, setSelectedPartId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadParts();
      setSelectedPartId("");
      setErrorMsg(null);
    }
  }, [isOpen]);

  async function loadParts() {
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("parts")
      .select("id, name, stock, cost_price")
      .gt("stock", 0)
      .order("name");
    
    if (!error && data) {
      setParts(data.map(p => ({
        id: p.id,
        label: p.name,
        subLabel: `Залишок: ${p.stock} шт., Собівартість: ${p.cost_price} ₴`,
        stock: p.stock,
        cost: p.cost_price
      })));
    } else {
      setErrorMsg("Помилка завантаження деталей");
    }
    setLoading(false);
  }

  async function handleSubmit() {
    setErrorMsg(null);
    if (!selectedPartId) {
      setErrorMsg("Оберіть деталь");
      return;
    }

    setIsSubmitting(true);
    // Для початку 1 шт (згідно плану)
    const result = await attachPartToDevice(deviceId, selectedPartId, 1);
    setIsSubmitting(false);

    if (result.success) {
      onClose();
    } else {
      setErrorMsg(result.error || "Сталася помилка");
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Списати деталь на техніку"
      description="Ця дія спише 1 обрану деталь зі складу і додасть її вартість до собівартості техніки (без створення ремонту)."
      size="md"
      footer={
        <div className="flex justify-end gap-3 w-full">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Скасувати
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || !selectedPartId || loading}>
            {isSubmitting ? "Списання..." : "Списати"}
          </Button>
        </div>
      }
    >
      <div className="py-4 space-y-4">
        {errorMsg && <InlineError message={errorMsg} onClose={() => setErrorMsg(null)} />}
        <div className="space-y-1">
          <label className="text-sm font-medium text-gray-700">Деталь зі складу</label>
          <SearchSelect
            options={parts}
            value={selectedPartId}
            onChange={setSelectedPartId}
            placeholder={loading ? "Завантаження..." : "Пошук деталі..."}
            label="Деталь зі складу"
            name="part_id"
          />
        </div>
      </div>
    </Modal>
  );
}

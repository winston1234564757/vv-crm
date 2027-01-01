'use client';

import { useId, useMemo, useState, useTransition } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Car,
  CheckCircle2,
  Circle,
  Fuel,
  Gauge,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  createAreaEntityAction,
  createAreaEventAction,
  createTaskFromAreaEventAction,
  deleteAreaEventAction,
  toggleAreaEventAction,
} from '@/app/life/(app)/areas/actions';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import ui from '@/components/life/ui/ui.module.css';
import {
  computeCarSummary,
  type LifeAreaEntityRow,
  type LifeAreaEventRow,
} from '@/lib/life/domain/areas';
import { formatMinor, parseOptionalMoneyInput } from '@/lib/life/domain/money';

type CarTab = 'fuel' | 'defects' | 'service';

export function CarAreaModule({
  entities,
  events,
  today,
}: {
  entities: readonly LifeAreaEntityRow[];
  events: readonly LifeAreaEventRow[];
  today: string;
}) {
  const vehicles = useMemo(
    () => entities.filter((e) => !e.deleted_at && !e.archived_at && e.area === 'car' && e.kind === 'vehicle'),
    [entities],
  );
  const [selectedCarId, setSelectedCarId] = useState<string>(vehicles[0]?.id ?? '');
  const activeCar = vehicles.find((v) => v.id === selectedCarId) ?? vehicles[0] ?? null;

  const [tab, setTab] = useState<CarTab>('fuel');
  const [addCarOpen, setAddCarOpen] = useState(false);
  const [newCarName, setNewCarName] = useState('');
  const [newCarOdo, setNewCarOdo] = useState('');
  const [newCarError, setNewCarError] = useState<string | null>(null);
  const newCarErrorId = useId();

  // Fuel form
  const [fuelLiters, setFuelLiters] = useState('');
  const [fuelOdo, setFuelOdo] = useState('');
  const [fuelCostUah, setFuelCostUah] = useState('');
  const [fuelError, setFuelError] = useState<string | null>(null);
  const fuelErrorId = useId();

  // Defect / Service form
  const [itemTitle, setItemTitle] = useState('');
  const [itemCostUah, setItemCostUah] = useState('');
  const [itemDue, setItemDue] = useState('');
  const [itemError, setItemError] = useState<string | null>(null);
  const itemErrorId = useId();

  const [pending, startTransition] = useTransition();

  const carEvents = useMemo(
    () =>
      events.filter(
        (e) => !e.deleted_at && !e.archived_at && e.area === 'car' && (!activeCar || e.entity_id === activeCar.id),
      ),
    [events, activeCar],
  );

  const initialOdo =
    activeCar && typeof activeCar.metadata.odometerKm === 'number'
      ? activeCar.metadata.odometerKm
      : null;
  const summary = useMemo(
    () => computeCarSummary(carEvents, activeCar?.id ?? null, initialOdo),
    [carEvents, activeCar, initialOdo],
  );

  const fuelEvents = carEvents.filter((e) => e.kind === 'fuel');
  const defectEvents = carEvents.filter((e) => e.kind === 'defect' || e.kind === 'repair');
  const serviceEvents = carEvents.filter((e) => e.kind === 'service');

  function selectVehicle(id: string) {
    setSelectedCarId(id);
    setFuelLiters('');
    setFuelOdo('');
    setFuelCostUah('');
    setFuelError(null);
    setItemTitle('');
    setItemCostUah('');
    setItemDue('');
    setItemError(null);
  }

  function handleAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    const clean = newCarName.trim();
    if (!clean || pending) return;
    let parsedOdo: number | null = null;
    if (newCarOdo.trim() !== '') {
      const n = Number(newCarOdo.replace(',', '.'));
      if (!Number.isFinite(n) || n < 0 || n > 2000000) {
        setNewCarError('Пробіг має бути числом від 0 до 2 000 000 км');
        return;
      }
      parsedOdo = Math.round(n);
    }
    setNewCarError(null);
    startTransition(async () => {
      const res = await createAreaEntityAction({
        area: 'car',
        kind: 'vehicle',
        title: clean,
        metadata: parsedOdo !== null ? { odometerKm: parsedOdo } : {},
      });
      if (res.ok && res.id) {
        setNewCarName('');
        setNewCarOdo('');
        setAddCarOpen(false);
        selectVehicle(res.id);
        emitLifeToast({ message: `Авто «${clean}» додано в гараж`, tone: 'ok' });
      } else {
        setNewCarError(res.error ?? 'Не вдалося додати авто');
      }
    });
  }

  function handleAddFuel(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCar || pending) return;
    const liters = Number(fuelLiters.replace(',', '.'));
    const odo = Number(fuelOdo.replace(',', '.'));
    if (!Number.isFinite(liters) || liters <= 0 || !Number.isFinite(odo) || odo <= 0) {
      setFuelError('Вкажи коректні літри та пробіг у км');
      return;
    }
    const parsedCost = parseOptionalMoneyInput(fuelCostUah);
    if (!parsedCost.ok) {
      setFuelError(parsedCost.error);
      return;
    }
    setFuelError(null);
    startTransition(async () => {
      const res = await createAreaEventAction({
        area: 'car',
        kind: 'fuel',
        entity_id: activeCar.id,
        title: `Заправка · ${liters} л (${Math.round(odo).toLocaleString('uk-UA')} км)`,
        occurred_on: today,
        metric_value: Math.round(odo),
        estimate_minor: parsedCost.minor,
        facts: { liters, odometerKm: Math.round(odo) },
      });
      if (res.ok) {
        setFuelLiters('');
        setFuelOdo('');
        setFuelCostUah('');
        emitLifeToast({ message: 'Заправку записано', tone: 'ok' });
      } else {
        setFuelError(res.error ?? 'Не вдалося зберегти заправку');
      }
    });
  }

  function handleAddDefectOrService(e: React.FormEvent, kind: 'defect' | 'service') {
    e.preventDefault();
    if (!activeCar || !itemTitle.trim() || pending) return;
    const parsedCost = parseOptionalMoneyInput(itemCostUah);
    if (!parsedCost.ok) {
      setItemError(parsedCost.error);
      return;
    }
    setItemError(null);
    startTransition(async () => {
      const res = await createAreaEventAction({
        area: 'car',
        kind,
        entity_id: activeCar.id,
        title: itemTitle.trim(),
        occurred_on: today,
        due_date: itemDue || null,
        estimate_minor: parsedCost.minor,
      });
      if (res.ok) {
        setItemTitle('');
        setItemCostUah('');
        setItemDue('');
        emitLifeToast({ message: kind === 'defect' ? 'Дефект зафіксовано' : 'ТО заплановано', tone: 'ok' });
      } else {
        setItemError(res.error ?? 'Не вдалося зберегти');
      }
    });
  }

  if (!activeCar) {
    return (
      <div className={`${ui.studioTile} space-y-5`}>
        <div>
          <h2 className="text-[22px] font-bold tracking-[-0.028em] text-[#141518]">Цифровий гараж</h2>
          <p className="text-[13.5px] text-[var(--life-text-muted)]">
            Додай своє авто, щоб рахувати реальну витрату пального л/100 км, вартість кілометра, дефекти й ТО.
          </p>
        </div>

        <form onSubmit={handleAddVehicle} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            required
            maxLength={100}
            value={newCarName}
            onChange={(e) => setNewCarName(e.target.value)}
            placeholder="Марка, модель і рік (напр. Седан 2012)"
            className="min-h-11 rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518] sm:col-span-6"
          />
          <input
            type="number"
            min={0}
            max={2000000}
            value={newCarOdo}
            aria-invalid={newCarError ? true : undefined}
            aria-describedby={newCarError ? newCarErrorId : undefined}
            onChange={(e) => {
              setNewCarOdo(e.target.value);
              if (newCarError) setNewCarError(null);
            }}
            placeholder="Пробіг, км"
            className="min-h-11 rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518] tabular-nums sm:col-span-3"
          />
          <button
            type="submit"
            disabled={pending || !newCarName.trim()}
            className="min-h-11 rounded-full bg-[#141518] px-5 text-[13.5px] font-semibold text-[#FCFCFA] disabled:opacity-40 sm:col-span-3"
          >
            Додати авто
          </button>
        </form>
        {newCarError ? (
          <p id={newCarErrorId} role="alert" className="text-[12.5px] font-medium text-[#B62539]">
            {newCarError}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Vehicle switcher + optional "+ Ще авто" */}
      <div className="flex flex-wrap items-center gap-2">
        {vehicles.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => selectVehicle(v.id)}
            className={`min-h-9 rounded-full px-3.5 text-[13px] font-medium ${
              v.id === activeCar.id
                ? 'bg-[#141518] text-[#FCFCFA]'
                : 'bg-white text-[#141518]'
            }`}
          >
            {v.title}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setAddCarOpen((v) => !v)}
          className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3.5 text-[12.5px] font-medium text-[var(--life-text-muted)] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] hover:text-[#141518]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Ще авто
        </button>
      </div>

      {addCarOpen && (
        <div className={`${ui.studioTile} space-y-2.5`}>
          <form onSubmit={handleAddVehicle} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              required
              maxLength={100}
              value={newCarName}
              onChange={(e) => setNewCarName(e.target.value)}
              placeholder="Марка, модель і рік"
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] sm:col-span-6"
            />
            <input
              type="number"
              min={0}
              max={2000000}
              value={newCarOdo}
              aria-invalid={newCarError ? true : undefined}
              aria-describedby={newCarError ? newCarErrorId : undefined}
              onChange={(e) => {
                setNewCarOdo(e.target.value);
                if (newCarError) setNewCarError(null);
              }}
              placeholder="Пробіг, км"
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] tabular-nums sm:col-span-3"
            />
            <button
              type="submit"
              disabled={pending || !newCarName.trim()}
              className="min-h-10 rounded-full bg-[#141518] px-4 text-[13px] font-semibold text-[#FCFCFA] disabled:opacity-40 sm:col-span-3"
            >
              Додати авто
            </button>
          </form>
          {newCarError ? (
            <p id={newCarErrorId} role="alert" className="text-[12px] font-medium text-[#B62539]">
              {newCarError}
            </p>
          ) : null}
        </div>
      )}

      {/* Slate Car Passport Hero */}
      <section
        className="rounded-[26px] p-6 text-[#FCFCFA] shadow-[0_14px_34px_-16px_rgba(19,25,29,0.55)]"
        style={{
          background: 'linear-gradient(148deg, #13191D 0%, #1A333D 58%, #1F4E5F 100%)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[22px] font-bold tracking-[-0.028em]">{activeCar.title}</h2>
            <p className="text-[13px] text-white/75">Бортжурнал пального, дефектів і сервісу</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/14 px-3 py-1.5 text-[12.5px] font-semibold text-[#BEEBF5] tabular-nums">
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
            {summary.latestOdometerKm !== null
              ? `${summary.latestOdometerKm.toLocaleString('uk-UA')} км`
              : 'Пробіг не задано'}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="text-[12px] text-white/70">Витрата пального</span>
            <strong className="mt-1 block text-[21px] font-bold tabular-nums">
              {summary.avgLitersPer100Km !== null ? `${summary.avgLitersPer100Km} л/100` : '—'}
            </strong>
            <span className="text-[11px] text-white/60">
              {summary.fuelCount < 2 ? 'Потрібно ≥2 заправки' : `По ${summary.fuelCount} заправках`}
            </span>
          </div>

          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="text-[12px] text-white/70">Вартість 1 км</span>
            <strong className="mt-1 block text-[21px] font-bold tabular-nums">
              {summary.costPerKmMinor !== null ? formatMinor(summary.costPerKmMinor) : '—'}
            </strong>
            <span className="text-[11px] text-white/60">Лише пальне</span>
          </div>

          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="text-[12px] text-white/70">Відкриті дефекти</span>
            <strong className="mt-1 block text-[21px] font-bold tabular-nums">
              {summary.openDefectsCount}
            </strong>
            <span className="text-[11px] text-white/60 tabular-nums">
              Кошторис: {formatMinor(summary.plannedRepairMinor)}
            </span>
          </div>

          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="text-[12px] text-white/70">Записано витрат</span>
            <strong className="mt-1 block text-[21px] font-bold tabular-nums">
              {formatMinor(summary.totalSpentMinor)}
            </strong>
            <span className="text-[11px] text-white/60">Заправки + закрите ТО</span>
          </div>
        </div>
      </section>

      <SegmentedControl<CarTab>
        ariaLabel="Розділи гаражу"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'fuel', label: 'Заправки', count: fuelEvents.length, icon: <Fuel className="h-3.5 w-3.5" aria-hidden="true" /> },
          { value: 'defects', label: 'Дефекти й ремонт', count: summary.openDefectsCount, icon: <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> },
          { value: 'service', label: 'ТО й документи', count: serviceEvents.length, icon: <Wrench className="h-3.5 w-3.5" aria-hidden="true" /> },
        ]}
      />

      {/* FUEL TAB */}
      {tab === 'fuel' && (
        <div className={`${ui.studioTile} space-y-4`}>
          <form onSubmit={handleAddFuel} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              required
              inputMode="decimal"
              value={fuelOdo}
              aria-invalid={fuelError ? true : undefined}
              aria-describedby={fuelError ? fuelErrorId : undefined}
              onChange={(e) => {
                setFuelOdo(e.target.value);
                if (fuelError) setFuelError(null);
              }}
              placeholder={summary.latestOdometerKm ? `Одометр (>${summary.latestOdometerKm})` : 'Одометр, км'}
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] tabular-nums sm:col-span-3"
            />
            <input
              type="text"
              required
              inputMode="decimal"
              value={fuelLiters}
              aria-invalid={fuelError ? true : undefined}
              aria-describedby={fuelError ? fuelErrorId : undefined}
              onChange={(e) => {
                setFuelLiters(e.target.value);
                if (fuelError) setFuelError(null);
              }}
              placeholder="Літри (напр. 40)"
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] tabular-nums sm:col-span-3"
            />
            <input
              type="text"
              inputMode="decimal"
              value={fuelCostUah}
              aria-invalid={fuelError ? true : undefined}
              aria-describedby={fuelError ? fuelErrorId : undefined}
              onChange={(e) => {
                setFuelCostUah(e.target.value);
                if (fuelError) setFuelError(null);
              }}
              placeholder="Сума, ₴ (опц.)"
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] tabular-nums sm:col-span-3"
            />
            <button
              type="submit"
              disabled={pending}
              className="min-h-10 rounded-full bg-[#141518] px-4 text-[13px] font-semibold text-[#FCFCFA] disabled:opacity-40 sm:col-span-3"
            >
              + Заправка
            </button>
          </form>
          {fuelError ? (
            <p id={fuelErrorId} role="alert" className="text-[12.5px] font-medium text-[#B62539]">
              {fuelError}
            </p>
          ) : null}

          {fuelEvents.length === 0 ? (
            <EmptyState
              icon={<Fuel className="h-5 w-5" />}
              title="Заправок ще немає"
              description="Запиши 2 заправки з пробігом — система сама порахує реальну витрату л/100 км."
            />
          ) : (
            <ul className="divide-y divide-[var(--life-separator)]">
              {fuelEvents.map((ev) => (
                <li key={ev.id} className="flex items-center justify-between gap-2 py-2.5 text-[13.5px]">
                  <div>
                    <p className="font-medium text-[#141518]">{ev.title}</p>
                    <p className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                      {ev.occurred_on}
                      {ev.estimate_minor ? ` · ${formatMinor(ev.estimate_minor)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await deleteAreaEventAction(ev.id);
                        if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося видалити заправку', tone: 'error' });
                      })
                    }
                    aria-label="Видалити заправку"
                    className="p-2 text-[var(--life-text-subtle)] hover:text-[#B62539]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* DEFECTS / SERVICE TABS */}
      {(tab === 'defects' || tab === 'service') && (
        <div className={`${ui.studioTile} space-y-4`}>
          <form
            onSubmit={(e) => handleAddDefectOrService(e, tab === 'defects' ? 'defect' : 'service')}
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
          >
            <input
              type="text"
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder={tab === 'defects' ? 'Дефект або ремонт (напр. Передні колодки)' : 'ТО або страховка (напр. Заміна масла)'}
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] sm:col-span-5"
            />
            <input
              type="text"
              inputMode="decimal"
              value={itemCostUah}
              aria-invalid={itemError ? true : undefined}
              aria-describedby={itemError ? itemErrorId : undefined}
              onChange={(e) => {
                setItemCostUah(e.target.value);
                if (itemError) setItemError(null);
              }}
              placeholder="Кошторис, ₴"
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] tabular-nums sm:col-span-2"
            />
            <input
              type="date"
              value={itemDue}
              onChange={(e) => setItemDue(e.target.value)}
              aria-label="Орієнтовна дата"
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-2.5 text-[12.5px] text-[#141518] sm:col-span-3"
            />
            <button
              type="submit"
              disabled={pending || !itemTitle.trim()}
              className="min-h-10 rounded-full bg-[#141518] px-4 text-[13px] font-semibold text-[#FCFCFA] disabled:opacity-40 sm:col-span-2"
            >
              <Plus className="inline h-3.5 w-3.5" aria-hidden="true" /> Додати
            </button>
          </form>
          {itemError ? (
            <p id={itemErrorId} role="alert" className="text-[12.5px] font-medium text-[#B62539]">
              {itemError}
            </p>
          ) : null}

          {(tab === 'defects' ? defectEvents : serviceEvents).length === 0 ? (
            <EmptyState
              icon={tab === 'defects' ? <Car className="h-5 w-5" /> : <Wrench className="h-5 w-5" />}
              title={tab === 'defects' ? 'Відкритих дефектів немає' : 'Записів ТО поки немає'}
              description="Фіксуй поломки з кошторисом або планову заміну розхідників і в 1 клік перетворюй на задачу."
            />
          ) : (
            <ul className="divide-y divide-[var(--life-separator)]">
              {(tab === 'defects' ? defectEvents : serviceEvents).map((ev) => {
                const done = Boolean(ev.completed_at);
                return (
                  <li key={ev.id} className="flex items-center justify-between gap-3 py-2.5">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await toggleAreaEventAction(ev.id, !done);
                          if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося оновити статус', tone: 'error' });
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      {done ? (
                        <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#0A7A53]" aria-hidden="true" />
                      ) : (
                        <Circle className="h-4.5 w-4.5 shrink-0 text-[#c5c5c0]" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p className={`truncate text-[14px] font-medium ${done ? 'text-[var(--life-text-subtle)] line-through' : 'text-[#141518]'}`}>
                          {ev.title}
                        </p>
                        <p className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                          {[ev.estimate_minor ? formatMinor(ev.estimate_minor) : null, ev.due_date ? `до ${ev.due_date}` : ev.occurred_on]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!done && !ev.task_id ? (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await createTaskFromAreaEventAction(ev.id);
                              if (res.ok) emitLifeToast({ message: 'Створено задачу для авто', tone: 'ok' });
                              else emitLifeToast({ message: res.error ?? 'Не вдалося створити задачу', tone: 'error' });
                            })
                          }
                          className="inline-flex min-h-7 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[11.5px] font-medium text-[#141518]"
                        >
                          У Задачі <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await deleteAreaEventAction(ev.id);
                            if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося видалити запис', tone: 'error' });
                          })
                        }
                        aria-label="Видалити запис"
                        className="p-1.5 text-[var(--life-text-subtle)] hover:text-[#B62539]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import type { TableOption } from "../../api/employeePanel";
import { Button, Input, Select } from "../../components/ui/controls";
import { t } from "../../i18n";
import { Field, Panel } from "./shared";

export function TablesManagement({
  tables,
  onSave,
}: {
  tables: TableOption[];
  onSave: (
    tableNumber: string,
    capacity: number,
    id?: number,
  ) => Promise<boolean | undefined>;
}) {
  const [selectedId, setSelectedId] = useState<number>();
  const [tableNumber, setTableNumber] = useState("");
  const [capacity, setCapacity] = useState("");

  function choose(id: number | undefined) {
    const table = tables.find((row) => row.id === id);
    setSelectedId(table?.id);
    setTableNumber(table?.tableNumber ?? "");
    setCapacity(table ? String(table.capacity) : "");
  }

  return (
    <Panel className="mt-5">
      <details>
        <summary className="cursor-pointer font-semibold text-[#e8b45f]">
          {t("Gestionar mesas")}
        </summary>
        <form
          className="mt-4 grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const name = tableNumber.trim();
            const seats = Number(capacity);
            if (!name || !Number.isInteger(seats) || seats < 1) return;
            const saved = await onSave(name, seats, selectedId);
            if (saved && selectedId === undefined) choose(undefined);
          }}
        >
          <Field label={t("Mesa que quieres editar")}>
            <Select
              value={selectedId ?? ""}
              onChange={(event) =>
                choose(
                  event.target.value ? Number(event.target.value) : undefined,
                )
              }
            >
              <option value="">{t("Añadir mesa")}</option>
              {tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.tableNumber}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Número de mesa")}>
              <Input
                required
                maxLength={10}
                value={tableNumber}
                onChange={(event) => setTableNumber(event.target.value)}
              />
            </Field>
            <Field label={t("Capacidad de la mesa")}>
              <Input
                required
                type="number"
                min="1"
                max="2147483647"
                step="1"
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
              />
            </Field>
          </div>
          <Button
            type="submit"
            className="justify-self-start"
            disabled={!tableNumber.trim() || !capacity}
          >
            {t(selectedId === undefined ? "Añadir mesa" : "Guardar mesa")}
          </Button>
        </form>
      </details>
    </Panel>
  );
}

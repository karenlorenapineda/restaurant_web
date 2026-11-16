import type { PositionOption } from "../../api/employeePanel";
import { useIntegrationCopy } from "../../integrationCopy";
import { Button, Input, Select } from "../../components/ui/controls";
import { T, t, useLocale } from "../../i18n";
import type { FormEvent } from "react";

import type { RecipeSupply } from "../../data/menu";
import type { EditableDish } from "../../menuStore";
import {
  countExistingSelectedDishes,
  getEditableDishKey,
  getMenuForEditing,
  isFeaturedDish,
  isGalleryDish,
} from "../../menuStore";
import { ORDER_STATUS_LABELS, ORDER_STATUSES } from "../../mocks/employeePanel";
import type {
  ChatMessage,
  EmployeeRecord,
  EmployeeSession,
  OrderRecord,
  SupplyRecord,
} from "../../mocks/employeePanel";
import {
  getDishRecipe,
  getDishRecipeSupplies,
  getOrderDishes,
  getOrderLines,
  normalizeOrderStatus,
} from "./helpers";
import {
  Checkbox,
  DeleteButton,
  Field,
  getInputClassName,
  inputClassName,
  Metric,
  Panel,
  StatusPill,
} from "./shared";
export function EmployeesManagement({
  apiMode = false,
  restaurants = [],
  positions = [],
  onSave,
  employees,
  isAdmin,
  onAdd,
  onDelete,
  onUpdate,
}: {
  apiMode?: boolean;
  positions?: PositionOption[];
  restaurants?: { id: number; name: string }[];
  onSave?: (id: number) => void;
  employees: EmployeeRecord[];
  isAdmin: boolean;
  onAdd: () => void;
  onDelete: (employeeId: number) => void;
  onUpdate: (
    employeeId: number,
    field: keyof EmployeeRecord,
    value: string | boolean,
  ) => void;
}) {
  const locale = useLocale();
  const labels = useIntegrationCopy();
  return (
    <Panel className="mt-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-3xl font-bold">
            <T>Gestion de empleados</T>
          </h3>
          <p className="mt-3 text-sm leading-7 text-zinc-400">
            {apiMode ? (
              labels.noEmployeeEdit
            ) : (
              <T>
                Los roles siguen la idea de RolesUsuario y Empleados de la base
                de datos. Solo admin puede cambiarlos.
              </T>
            )}
          </p>
        </div>
        {isAdmin && (
          <Button onClick={onAdd} type="button">
            <T>Anadir empleado</T>
          </Button>
        )}
      </div>

      {!isAdmin ? (
        <p className="mt-5 rounded-sm border border-[#e8b45f]/60 bg-black/25 p-4 text-sm text-zinc-300">
          <T>
            Has entrado con rol empleado. Puedes consultar el equipo, pero el
            cambio de roles queda reservado a administracion.
          </T>
        </p>
      ) : null}

      <div className="mt-6 grid gap-4">
        {employees.map((employee) => (
          <div
            className="grid gap-4 rounded-sm border border-white/10 bg-zinc-950/60 p-4 lg:grid-cols-[1.1fr_1fr_0.85fr_0.7fr_0.6fr_auto]"
            key={employee.id}
          >
            {apiMode ? (
              <>
                <Field label={labels.firstName}>
                  <Input
                    value={employee.firstName ?? ""}
                    readOnly={!isAdmin}
                    onChange={(e) =>
                      onUpdate(employee.id, "firstName", e.target.value)
                    }
                  />
                </Field>
                <Field label={labels.lastName}>
                  <Input
                    value={employee.lastName ?? ""}
                    readOnly={!isAdmin}
                    onChange={(e) =>
                      onUpdate(employee.id, "lastName", e.target.value)
                    }
                  />
                </Field>
                <Field label={labels.phone}>
                  <Input
                    type="tel"
                    value={employee.phone}
                    readOnly={!isAdmin}
                    onChange={(e) =>
                      onUpdate(employee.id, "phone", e.target.value)
                    }
                  />
                </Field>
                <Field label={labels.positionId}>
                  <Select
                    aria-label={labels.positionId}
                    value={employee.positionId ?? ""}
                    disabled={
                      !isAdmin || !positions.length || employee.protectedAdmin
                    }
                    onChange={(e) =>
                      onUpdate(employee.id, "positionId", e.target.value)
                    }
                  >
                    <option value="" disabled>
                      {labels.select}
                    </option>
                    {employee.positionId &&
                      !positions.some(
                        (item) => item.id === employee.positionId,
                      ) && (
                        <option value={employee.positionId} disabled>
                          {employee.position || labels.select}
                        </option>
                      )}
                    {positions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                  {employee.protectedAdmin && (
                    <p role="status">
                      {
                        {
                          es: "El último administrador no puede cambiar de puesto ni darse de baja.",
                          en: "The last administrator cannot change position or be deactivated.",
                          pt: "O último administrador não pode mudar de cargo nem ser desativado.",
                        }[locale]
                      }
                    </p>
                  )}
                  {!positions.length && (
                    <p role="status">{labels.noPositions}</p>
                  )}
                </Field>
                {employee.id < 0 ? (
                  <>
                    <p className="text-sm text-zinc-300">
                      {labels.existingUserNote}
                    </p>
                    <Field label={labels.userId}>
                      <Input
                        type="number"
                        min="1"
                        value={employee.userId ?? ""}
                        onChange={(e) =>
                          onUpdate(employee.id, "userId", e.target.value)
                        }
                      />
                    </Field>
                    <Field label={labels.restaurantId}>
                      <Select
                        value={employee.restaurantId ?? ""}
                        onChange={(e) =>
                          onUpdate(employee.id, "restaurantId", e.target.value)
                        }
                      >
                        <option value="" disabled>
                          —
                        </option>
                        {restaurants.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </>
                ) : (
                  <>
                    <Field label={t("Email")}>
                      <Input value={employee.email} readOnly />
                    </Field>
                    <Field label={t("Rol")}>
                      <Input value={employee.roleName ?? ""} readOnly />
                    </Field>
                  </>
                )}
              </>
            ) : (
              <>
                <Field label={t("Nombre")}>
                  <Input
                    className="mt-2"
                    onChange={(event) =>
                      onUpdate(employee.id, "name", event.target.value)
                    }
                    value={employee.name}
                  />
                </Field>
                <Field label={t("Email")}>
                  <Input
                    className="mt-2"
                    onChange={(event) =>
                      onUpdate(employee.id, "email", event.target.value)
                    }
                    type="email"
                    value={employee.email}
                  />
                </Field>
                <Field label={t("Cargo")}>
                  <Input
                    className="mt-2"
                    onChange={(event) =>
                      onUpdate(employee.id, "position", event.target.value)
                    }
                    value={employee.position}
                  />
                </Field>
                <Field label={t("Rol")}>
                  <Select
                    className="mt-2"
                    disabled={!isAdmin}
                    onChange={(event) =>
                      onUpdate(employee.id, "role", event.target.value)
                    }
                    value={employee.role}
                  >
                    <option value="admin">
                      <T>admin</T>
                    </option>
                    <option value="empleado">
                      <T>empleado</T>
                    </option>
                    <option value="cocina">
                      <T>cocina</T>
                    </option>
                  </Select>
                </Field>
              </>
            )}
            <label className="flex items-end gap-3 pb-3 text-sm font-semibold text-zinc-200">
              <input
                disabled={
                  apiMode &&
                  (!isAdmin || employee.id < 0 || employee.protectedAdmin)
                }
                checked={employee.active}
                className="h-5 w-5 accent-[#e8b45f]"
                onChange={(event) =>
                  onUpdate(employee.id, "active", event.target.checked)
                }
                type="checkbox"
              />
              <T>Activo</T>
            </label>
            <div className="flex items-end justify-end pb-2">
              {apiMode && isAdmin && (
                <Button onClick={() => onSave?.(employee.id)} type="button">
                  {t("Guardar cambios")}
                </Button>
              )}
              {(!apiMode || employee.id < 0) && (
                <DeleteButton
                  label={t("Eliminar {value0}", { value0: employee.name })}
                  onClick={() => onDelete(employee.id)}
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

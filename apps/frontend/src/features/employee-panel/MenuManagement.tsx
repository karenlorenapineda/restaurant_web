import {
  DishSearch,
  SearchPagination,
  useDishSearch,
} from "../../search/DishSearch";
import { parseCop } from "../../api/client";
import { useIntegrationCopy } from "../../integrationCopy";
import type { UnitOption } from "../../api/employeePanel";
import { T, t, useLocale } from "../../i18n";
import type { FormEvent } from "react";

import type { RecipeSupply } from "../../data/menu";
import type { EditableDish } from "../../menuStore";
import {
  countExistingSelectedDishes,
  getEditableDishKey,
  getMenuForEditing,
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
import { DishImageUploader } from "./DishImageUploader";
export function MenuManagement({
  apiMode = false,
  units = [],
  canEdit,
  deleteDish,
  dishes,
  draft,
  galleryKeys,
  isCreatingDish,
  saveDish,
  saveMessage,
  sections,
  selectedDishKey,
  selectDish,
  startNewDish,
  supplies,
  toggleGalleryDish,
  updateDraft,
}: {
  apiMode?: boolean;
  units?: UnitOption[];
  canEdit: boolean;
  deleteDish: (dish: EditableDish) => void;
  dishes: EditableDish[];
  draft: EditableDish | null;
  galleryKeys: string[];
  isCreatingDish: boolean;
  saveDish: () => void;
  saveMessage: string;
  sections: ReturnType<typeof getMenuForEditing>;
  selectedDishKey: string;
  selectDish: (dish: EditableDish) => void;
  startNewDish: () => void;
  supplies: SupplyRecord[];
  toggleGalleryDish: (isGallery: boolean) => void;
  updateDraft: (
    field: keyof EditableDish,
    value: string | boolean | string[] | RecipeSupply[],
  ) => void;
}) {
  useLocale();
  const search = useDishSearch(dishes);
  const labels = useIntegrationCopy();
  return (
    <>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Metric label={t("Platos")} value={String(dishes.length)} />
        <Metric
          label={t("Disponibles")}
          value={String(dishes.filter((dish) => dish.available).length)}
        />
        <Metric
          label={t("Galeria")}
          value={String(countExistingSelectedDishes(galleryKeys, dishes))}
        />
      </div>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <Panel>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="font-display text-3xl font-bold">
              <T>Platos</T>
            </h3>
            {canEdit ? (
              <button
                className="rounded-sm bg-[#e8b45f] px-4 py-3 text-sm font-bold uppercase tracking-[0.1em] text-zinc-950 transition hover:bg-white"
                onClick={startNewDish}
                type="button"
              >
                <T>Anadir plato</T>
              </button>
            ) : null}
          </div>
          <DishSearch search={search} />
          {!search.total && (
            <p className="mt-5 text-zinc-300">
              {t("No hay platos que coincidan con los filtros.")}
            </p>
          )}
          <div className="mt-5 grid gap-3">
            {search.visible.map((dish) => (
              <div
                className={`rounded-sm border p-4 text-left transition ${
                  getEditableDishKey(dish) === selectedDishKey &&
                  !isCreatingDish
                    ? "border-[#e8b45f] bg-[#333333]"
                    : "border-white/10 bg-zinc-950/75 hover:border-[#e8b45f]"
                }`}
                key={`${dish.categoryTitle}-${getEditableDishKey(dish)}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={() => selectDish(dish)}
                    type="button"
                  >
                    <p className="font-bold text-zinc-100">{t(dish.name)}</p>
                    <p className="mt-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#e8b45f]">
                      {t(dish.categoryTitle)}
                      {isGalleryDish(dish, galleryKeys)
                        ? ` / ${t("Galeria")}`
                        : ""}
                    </p>
                  </button>
                  <span className="text-sm font-bold text-[#e8b45f]">
                    {dish.price}
                  </span>
                  {canEdit ? (
                    <DeleteButton
                      label={t("Eliminar {value0}", { value0: t(dish.name) })}
                      onClick={() => deleteDish(dish)}
                    />
                  ) : null}
                </div>
              </div>
            ))}
          </div>
          <SearchPagination search={search} />
        </Panel>

        <Panel>
          <h3 className="font-display text-3xl font-bold">
            {canEdit
              ? t(isCreatingDish ? "Nuevo plato" : "Editar plato")
              : t("Detalle del plato")}
          </h3>
          {!canEdit ? (
            <p className="mt-4 rounded-sm border border-white/10 bg-black/25 p-4 text-sm text-zinc-300">
              <T>
                Vista para cocina: puedes revisar platos, categorias,
                disponibilidad y descripcion, pero la edicion queda para
                administracion.
              </T>
            </p>
          ) : null}
          {draft ? (
            <form
              className="mt-6 grid gap-5"
              onSubmit={(event) => {
                event.preventDefault();
                if (canEdit) saveDish();
              }}
            >
              <Field label={t("Nombre")}>
                <input
                  className={getInputClassName(canEdit)}
                  onChange={(event) => updateDraft("name", event.target.value)}
                  readOnly={!canEdit}
                  type="text"
                  value={draft.name}
                />
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t("Categoria")}>
                  <select
                    className={getInputClassName(canEdit)}
                    disabled={!canEdit}
                    onChange={(event) =>
                      updateDraft(
                        apiMode ? "categoryId" : "categoryTitle",
                        event.target.value,
                      )
                    }
                    value={
                      apiMode ? (draft.categoryId ?? "") : draft.categoryTitle
                    }
                  >
                    {sections.map((section) => (
                      <option
                        key={section.id ?? section.title}
                        value={apiMode ? section.id : section.title}
                      >
                        {section.title}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={apiMode ? labels.price : t("Precio")}>
                  <input
                    className={getInputClassName(canEdit)}
                    onChange={(event) =>
                      updateDraft("price", event.target.value)
                    }
                    readOnly={!canEdit}
                    type={apiMode ? "number" : "text"}
                    min="0"
                    step="0.01"
                    value={
                      apiMode && /COP|\$/.test(draft.price)
                        ? parseCop(draft.price)
                        : draft.price
                    }
                  />
                </Field>
              </div>

              <div className="grid gap-3">
                <Field label={t("Imagen (URL)")}>
                  <input
                    className={getInputClassName(canEdit)}
                    onChange={(event) => updateDraft("image", event.target.value)}
                    placeholder="/images/bandeja-paisa.jpg o /api/files/12/raw"
                    readOnly={!canEdit}
                    type="text"
                    value={draft.image ?? ""}
                  />
                </Field>
                <DishImageUploader
                  key={isCreatingDish ? "__new__" : selectedDishKey}
                  canEdit={canEdit}
                  dishKey={isCreatingDish ? "__new__" : selectedDishKey}
                  image={draft.image}
                  onChange={(url) => updateDraft("image", url)}
                />
              </div>

              <Field label={t("Descripcion")}>
                <textarea
                  className={`${getInputClassName(canEdit)} min-h-36`}
                  onChange={(event) =>
                    updateDraft("description", event.target.value)
                  }
                  readOnly={!canEdit}
                  value={draft.description}
                />
              </Field>

              <Field label={t("Receta interna")}>
                <textarea
                  className={`${getInputClassName(canEdit)} min-h-36`}
                  onChange={(event) =>
                    updateDraft("recipe", event.target.value)
                  }
                  readOnly={!canEdit}
                  value={getDishRecipe(draft)}
                />
              </Field>

              <RecipeSuppliesEditor
                apiMode={apiMode}
                units={units}
                canEdit={canEdit}
                onChange={(recipeSupplies) =>
                  updateDraft("recipeSupplies", recipeSupplies)
                }
                recipeSupplies={getDishRecipeSupplies(draft)}
                supplies={supplies}
              />

              {canEdit ? (
                <>
                  <Checkbox
                    checked={draft.available}
                    label={t("Disponible en la carta")}
                    onChange={(checked) => updateDraft("available", checked)}
                  />
                  <Checkbox
                    checked={isGalleryDish(draft, galleryKeys)}
                    label={t("Mostrar imagen del plato en la galeria")}
                    onChange={toggleGalleryDish}
                  />
                </>
              ) : (
                <div className="grid gap-3 text-sm font-semibold text-zinc-300 sm:grid-cols-2">
                  <StatusPill
                    label={draft.available ? "Disponible" : "No disponible"}
                  />
                  <StatusPill
                    label={
                      isGalleryDish(draft, galleryKeys)
                        ? "En galeria"
                        : "Fuera de galeria"
                    }
                  />
                </div>
              )}

              {saveMessage ? (
                <p className="text-sm font-semibold text-[#e8b45f]">
                  {t(saveMessage)}
                </p>
              ) : null}

              {canEdit ? (
                <button
                  className="rounded-sm bg-[#e8b45f] px-5 py-4 font-bold uppercase tracking-[0.12em] text-zinc-950 transition hover:bg-white"
                  onClick={saveDish}
                  type="button"
                >
                  <T>Guardar cambios</T>
                </button>
              ) : null}
            </form>
          ) : (
            <p className="mt-6 text-zinc-400">
              <T>No hay platos para editar.</T>
            </p>
          )}
        </Panel>
      </div>
    </>
  );
}

function RecipeSuppliesEditor({
  apiMode = false,
  units = [],
  canEdit,
  onChange,
  recipeSupplies,
  supplies,
}: {
  apiMode?: boolean;
  units?: UnitOption[];
  canEdit: boolean;
  onChange: (recipeSupplies: RecipeSupply[]) => void;
  recipeSupplies: RecipeSupply[];
  supplies: SupplyRecord[];
}) {
  const firstSupply = supplies[0];

  function updateRecipeSupply(
    index: number,
    field: keyof RecipeSupply,
    value: string,
  ) {
    onChange(
      recipeSupplies.map((recipeSupply, currentIndex) =>
        currentIndex === index
          ? { ...recipeSupply, [field]: value }
          : recipeSupply,
      ),
    );
  }

  function addRecipeSupply() {
    onChange([
      ...recipeSupplies,
      {
        quantity: "1",
        ...(apiMode
          ? { ingredientId: firstSupply?.id, unitId: firstSupply?.unitId }
          : {}),
        supplyName: firstSupply?.name ?? "Nuevo insumo",
        unit: firstSupply?.unit ?? "und",
      },
    ]);
  }

  function removeRecipeSupply(index: number) {
    onChange(
      recipeSupplies.filter((_, currentIndex) => currentIndex !== index),
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-semibold text-zinc-200">
          <T>Insumos de la receta</T>
        </p>
        {canEdit ? (
          <button
            className="rounded-sm border border-[#e8b45f] px-4 py-2 text-xs font-bold uppercase tracking-[0.1em] text-[#e8b45f] transition hover:bg-[#e8b45f] hover:text-zinc-950"
            disabled={apiMode && !supplies.length}
            onClick={addRecipeSupply}
            type="button"
          >
            <T>Anadir insumo</T>
          </button>
        ) : null}
      </div>

      <div className="mt-3 grid gap-3">
        {recipeSupplies.length > 0 ? (
          recipeSupplies.map((recipeSupply, index) => (
            <div
              className={`grid gap-3 rounded-sm border border-white/10 bg-zinc-950/60 p-3 ${
                canEdit
                  ? "md:grid-cols-[1fr_0.45fr_0.45fr_auto]"
                  : "md:grid-cols-[1fr_0.45fr_0.45fr]"
              }`}
              key={index}
            >
              <select
                className={getInputClassName(canEdit)}
                disabled={!canEdit}
                onChange={(event) => {
                  const selectedSupply = supplies.find((supply) =>
                    apiMode
                      ? supply.id === Number(event.target.value)
                      : supply.name === event.target.value,
                  );

                  onChange(
                    recipeSupplies.map((recipeSupplyItem, currentIndex) =>
                      currentIndex === index
                        ? {
                            ...recipeSupplyItem,
                            supplyName:
                              selectedSupply?.name ?? event.target.value,
                            ...(apiMode
                              ? {
                                  ingredientId: selectedSupply?.id,
                                  unitId: selectedSupply?.unitId,
                                }
                              : {}),
                            unit: selectedSupply?.unit ?? recipeSupplyItem.unit,
                          }
                        : recipeSupplyItem,
                    ),
                  );
                }}
                value={
                  apiMode
                    ? (recipeSupply.ingredientId ?? "")
                    : recipeSupply.supplyName
                }
              >
                {supplies.map((supply) => (
                  <option
                    key={supply.id}
                    value={apiMode ? supply.id : supply.name}
                  >
                    {t(supply.name)}
                  </option>
                ))}
                {!apiMode &&
                !supplies.some(
                  (supply) => supply.name === recipeSupply.supplyName,
                ) ? (
                  <option
                    value={
                      apiMode
                        ? (recipeSupply.ingredientId ?? "")
                        : recipeSupply.supplyName
                    }
                  >
                    {recipeSupply.supplyName}
                  </option>
                ) : null}
              </select>
              <input
                className={getInputClassName(canEdit)}
                onChange={(event) =>
                  updateRecipeSupply(index, "quantity", event.target.value)
                }
                readOnly={!canEdit}
                value={recipeSupply.quantity}
              />
              {apiMode ? (
                <select
                  aria-label={t("Unidad")}
                  className={getInputClassName(canEdit)}
                  disabled={!canEdit}
                  value={recipeSupply.unitId ?? ""}
                  onChange={(event) =>
                    onChange(
                      recipeSupplies.map((item, i) =>
                        i === index
                          ? {
                              ...item,
                              unitId: Number(event.target.value),
                              unit:
                                units.find(
                                  (unit) =>
                                    unit.id === Number(event.target.value),
                                )?.abbreviation ?? "",
                            }
                          : item,
                      ),
                    )
                  }
                >
                  <option value="" disabled>
                    —
                  </option>
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.abbreviation}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className={getInputClassName(canEdit)}
                  onChange={(event) =>
                    updateRecipeSupply(index, "unit", event.target.value)
                  }
                  readOnly={!canEdit}
                  value={recipeSupply.unit}
                />
              )}
              {canEdit ? (
                <div className="flex items-end justify-end pb-2">
                  <DeleteButton
                    label={t("Quitar {value0}", {
                      value0: recipeSupply.supplyName,
                    })}
                    onClick={() => removeRecipeSupply(index)}
                  />
                </div>
              ) : null}
            </div>
          ))
        ) : (
          <p className="rounded-sm border border-white/10 bg-black/20 p-4 text-sm text-zinc-400">
            <T>No hay insumos asignados a esta receta.</T>
          </p>
        )}
      </div>
    </div>
  );
}

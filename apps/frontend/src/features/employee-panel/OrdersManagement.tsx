import type { TableOption } from "../../api/employeePanel";
import { transitions } from "../../api/orders";
import type { ApiOrderStatus } from "../../api/orders";
import { useIntegrationCopy } from "../../integrationCopy";
import { T, t, useLocale } from "../../i18n";
import { isOnlineOrder } from "../../onlineOrderStore";
import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/ui/controls";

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
export function OrdersManagement({
  apiMode = false,
  tables = [],
  canEdit,
  canViewRecipe,
  dishes,
  onAdd,
  onCancelPending,
  onConfirmPending,
  onDelete,
  onRemoveCancelled,
  onSelect,
  onTogglePendingRemovedIngredient,
  onToggleRemovedIngredient,
  onUpdate,
  onUpdateDishQuantity,
  onUpdatePending,
  onUpdatePendingDishQuantity,
  orders,
  pendingOrder,
  selectedOrderId,
}: {
  apiMode?: boolean;
  tables?: TableOption[];
  canEdit: boolean;
  canViewRecipe: boolean;
  dishes: EditableDish[];
  onAdd: () => void;
  onCancelPending: () => void;
  onConfirmPending: () => void;
  onDelete: (orderId: number) => void;
  onRemoveCancelled?: (orderId: number) => void;
  onSelect: (orderId: number) => void;
  onTogglePendingRemovedIngredient: (
    dish: EditableDish,
    ingredient: string,
    checked: boolean,
  ) => void;
  onToggleRemovedIngredient: (
    orderId: number,
    dish: EditableDish,
    ingredient: string,
    checked: boolean,
  ) => void;
  onUpdate: (orderId: number, field: keyof OrderRecord, value: string) => void;
  onUpdateDishQuantity: (
    orderId: number,
    dish: EditableDish,
    quantity: number,
  ) => void;
  onUpdatePending: (field: keyof OrderRecord, value: string) => void;
  onUpdatePendingDishQuantity: (dish: EditableDish, quantity: number) => void;
  orders: OrderRecord[];
  pendingOrder: OrderRecord | null;
  selectedOrderId: number | null;
}) {
  useLocale();
  const [draggedOrderId, setDraggedOrderId] = useState<number>();
  const labels = useIntegrationCopy();
  const statuses = apiMode
    ? (["queued", "preparing", "ready", "completed", "cancelled"] as const)
    : ORDER_STATUSES;
  const statusLabel = (status: string) =>
    apiMode
      ? labels[status as ApiOrderStatus]
      : ORDER_STATUS_LABELS[status as keyof typeof ORDER_STATUS_LABELS];
  const isPendingOrder = Boolean(pendingOrder);
  const orderStatus = (order: OrderRecord) =>
    apiMode ? order.status : normalizeOrderStatus(order.status);
  const destinations = (order: OrderRecord): readonly string[] =>
    apiMode
      ? (transitions[order.status as ApiOrderStatus] ?? [])
      : ORDER_STATUSES.filter((status) => status !== orderStatus(order));
  const draggedOrder = orders.find((order) => order.id === draggedOrderId);
  const dropTargets = draggedOrder ? destinations(draggedOrder) : [];
  const selectedOrder =
    pendingOrder ??
    orders.find((order) => order.id === selectedOrderId) ??
    orders[0] ??
    null;
  const selectedIsOnline = selectedOrder ? isOnlineOrder(selectedOrder) : false;
  const selectedOrderDishes = selectedOrder
    ? getOrderDishes(selectedOrder, dishes)
    : [];

  return (
    <Panel className="mt-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-3xl font-bold">
            <T>Pedidos</T>
          </h3>
          <p className="mt-3 text-sm leading-7 text-zinc-400">
            {apiMode ? (
              labels.stockNote
            ) : (
              <T>
                Tablero visual basado en pedidos: cola, preparacion y terminado.
              </T>
            )}
          </p>
          {orders.length > 0 && !isPendingOrder && (
            <p className="text-sm text-zinc-400">{labels.orderDragHint}</p>
          )}
        </div>
        {canEdit ? (
          <button
            className="rounded-sm bg-[#e8b45f] px-4 py-3 text-sm font-bold uppercase tracking-[0.1em] text-zinc-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isPendingOrder}
            onClick={onAdd}
            type="button"
          >
            {t(isPendingOrder ? "Pedido pendiente" : "Anadir pedido")}
          </button>
        ) : null}
      </div>

      {!canEdit ? (
        <p className="mt-5 rounded-sm border border-white/10 bg-black/25 p-4 text-sm text-zinc-300">
          <T>
            Cocina puede ver pedidos y cambiarlos de estado, pero crear pedidos
            queda para sala y administracion.
          </T>
        </p>
      ) : null}

      {isPendingOrder ? (
        <p className="mt-5 rounded-sm border border-[#e8b45f]/60 bg-black/25 p-4 text-sm font-semibold text-zinc-200">
          {apiMode ? (
            <>
              {labels.unsaved}. {labels.stockNote}
            </>
          ) : (
            <T>
              Pedido sin confirmar: puedes revisarlo y cambiar platos/opciones.
              Los insumos se descontaran solo al confirmar.
            </T>
          )}
        </p>
      ) : null}

      <div className="mt-6 grid grid-flow-col auto-cols-[minmax(15rem,1fr)] gap-4 overflow-x-auto pb-2 2xl:auto-cols-[minmax(12rem,1fr)]">
        {statuses.map((status) => {
          const statusOrders = orders.filter(
            (order) => orderStatus(order) === status,
          );
          const canDrop = !isPendingOrder && dropTargets.includes(status);

          return (
            <section
              aria-label={statusLabel(status)}
              className={`min-h-[360px] min-w-0 break-words rounded-sm border p-4 transition-colors ${
                canDrop
                  ? "border-dashed border-[#e8b45f] bg-[#e8b45f]/10"
                  : "border-white/10 bg-zinc-950/45"
              }`}
              key={status}
              onDragOver={(event) => {
                if (!canDrop) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDrop={(event) => {
                if (!canDrop || !draggedOrder) return;
                event.preventDefault();
                setDraggedOrderId(undefined);
                onUpdate(draggedOrder.id, "status", status);
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <h4 className="font-display text-2xl font-bold">
                  {statusLabel(status)}
                </h4>
                <span className="rounded-sm bg-black/35 px-3 py-1 text-xs font-bold text-[#e8b45f]">
                  {statusOrders.length}
                </span>
              </div>
              <div className="mt-4 grid gap-3">
                {statusOrders.map((order) => {
                  const canDrag =
                    !isPendingOrder && destinations(order).length > 0;
                  return (
                    <button
                      className={`rounded-sm border p-4 text-left transition ${
                        selectedOrder?.id === order.id
                          ? "border-[#e8b45f] bg-[#333333]"
                          : "border-white/10 bg-black/30 hover:border-[#e8b45f]"
                      } ${canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} ${
                        draggedOrderId === order.id ? "opacity-60" : ""
                      }`}
                      key={order.id}
                      onClick={() => onSelect(order.id)}
                      type="button"
                      aria-pressed={selectedOrder?.id === order.id}
                      draggable={canDrag}
                      onDragStart={(event) => {
                        if (!canDrag) {
                          event.preventDefault();
                          return;
                        }
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData(
                          "text/plain",
                          String(order.id),
                        );
                        setDraggedOrderId(order.id);
                        onSelect(order.id);
                      }}
                      onDragEnd={() => setDraggedOrderId(undefined)}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-bold text-white">
                            {t(order.table)}
                            {isOnlineOrder(order) ? (
                              <span className="ml-2 rounded-sm border border-[#e8b45f]/50 px-1.5 py-0.5 text-[10px] text-[#e8b45f]">
                                {t("Pedido online")}
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-1 text-sm text-zinc-400">
                            {order.customer}
                          </p>
                        </div>
                        <span className="text-sm font-bold text-[#e8b45f]">
                          {order.total}
                        </span>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-zinc-300">
                        {isOnlineOrder(order)
                          ? order.cartItems
                              .map(
                                (item) => `${item.quantity} × ${t(item.name)}`,
                              )
                              .join(", ")
                          : t(order.items)}
                      </p>
                      {order.notes ? (
                        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.1em] text-[#e8b45f]">
                          {order.notes}
                        </p>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {selectedOrder ? (
        <div className="mt-6 rounded-sm border border-[#e8b45f]/50 bg-black/25 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h4 className="font-display text-3xl font-bold">
                {apiMode && isPendingOrder
                  ? labels.unsaved
                  : t(selectedOrder.table)}{" "}
                · {selectedOrder.customer}
              </h4>
              {apiMode && !isPendingOrder && selectedOrder.phone && (
                <p className="mt-2 text-sm text-zinc-300">
                  {labels.customerPhone}: {selectedOrder.phone}
                </p>
              )}
              <p className="mt-3 max-w-3xl leading-7 text-zinc-300">
                {selectedIsOnline && isOnlineOrder(selectedOrder)
                  ? selectedOrder.cartItems
                      .map((item) => `${item.quantity} × ${t(item.name)}`)
                      .join(", ")
                  : t(
                      selectedOrder.items ||
                        "Selecciona platos para este pedido.",
                    )}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              {apiMode &&
                !isPendingOrder &&
                selectedOrder.status === "preparing" && (
                  <Button
                    onClick={() =>
                      onUpdate(selectedOrder.id, "status", "ready")
                    }
                  >
                    {t("Marcar como listo")}
                  </Button>
                )}
              <select
                aria-label={t("Estado")}
                disabled={
                  apiMode &&
                  (isPendingOrder ||
                    !transitions[selectedOrder.status as ApiOrderStatus]
                      ?.length)
                }
                className="rounded-sm border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm font-bold uppercase tracking-[0.1em] text-white outline-none transition focus:border-[#e8b45f]"
                onChange={(event) =>
                  isPendingOrder
                    ? onUpdatePending("status", event.target.value)
                    : onUpdate(selectedOrder.id, "status", event.target.value)
                }
                value={
                  apiMode
                    ? selectedOrder.status
                    : normalizeOrderStatus(selectedOrder.status)
                }
              >
                {(apiMode
                  ? [
                      selectedOrder.status,
                      ...(!isPendingOrder
                        ? (transitions[
                            selectedOrder.status as ApiOrderStatus
                          ] ?? [])
                        : []),
                    ]
                  : ORDER_STATUSES
                ).map((status) => (
                  <option key={status} value={status}>
                    {statusLabel(status)}
                  </option>
                ))}
              </select>
              {!isPendingOrder &&
                selectedOrder.status === "cancelled" &&
                onRemoveCancelled && (
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (
                        window.confirm(
                          t("¿Borrar definitivamente este pedido cancelado?"),
                        )
                      )
                        onRemoveCancelled(selectedOrder.id);
                    }}
                  >
                    {t("Borrar pedido definitivamente")}
                  </Button>
                )}
              {isPendingOrder ? (
                <>
                  <button
                    className="rounded-sm bg-[#e8b45f] px-5 py-3 text-sm font-bold uppercase tracking-[0.1em] text-zinc-950 transition hover:bg-white"
                    onClick={onConfirmPending}
                    type="button"
                  >
                    <T>Confirmar pedido</T>
                  </button>
                  <button
                    className="rounded-sm border border-zinc-700 px-5 py-3 text-sm font-bold uppercase tracking-[0.1em] text-zinc-300 transition hover:border-[#e8b45f] hover:text-white"
                    onClick={onCancelPending}
                    type="button"
                  >
                    <T>Cancelar</T>
                  </button>
                </>
              ) : canEdit &&
                (!apiMode ||
                  transitions[selectedOrder.status as ApiOrderStatus]?.includes(
                    "cancelled",
                  )) ? (
                <DeleteButton
                  label={
                    apiMode
                      ? labels.cancel
                      : `Eliminar pedido ${selectedOrder.table}`
                  }
                  onClick={() => onDelete(selectedOrder.id)}
                />
              ) : null}
            </div>
          </div>

          {selectedIsOnline && isOnlineOrder(selectedOrder) ? (
            <div className="mt-5 border-t border-white/15 pt-5 text-sm text-zinc-300">
              <p className="font-semibold text-[#e8b45f]">
                {t("Pedido online")} ·{" "}
                {t(
                  selectedOrder.fulfillment === "pickup"
                    ? "Recogida"
                    : "Domicilio",
                )}
              </p>
              <p className="mt-2">
                {t("Telefono")}: {selectedOrder.phone}
              </p>
              {selectedOrder.address ? (
                <p className="mt-1">
                  {t("Direccion")}: {selectedOrder.address}
                </p>
              ) : null}
              <p className="mt-1">
                {new Date(selectedOrder.createdAt).toLocaleString()}
              </p>
              <div className="mt-3 border-t border-white/10 pt-3">
                {selectedOrder.cartItems.map((item) => (
                  <p className="py-0.5" key={item.dishKey}>
                    {item.quantity} × {t(item.name)} ·{" "}
                    {new Intl.NumberFormat("es-CO").format(
                      item.unitPrice * item.quantity,
                    )}{" "}
                    COP
                  </p>
                ))}
              </div>
              <p className="mt-3 text-xs text-zinc-500">
                {t(
                  "El pedido online es una vista previa local; no descuenta inventario ni procesa pagos.",
                )}
              </p>
            </div>
          ) : null}

          {canEdit && !selectedIsOnline && (!apiMode || isPendingOrder) ? (
            <div className="mt-5 grid gap-4 md:grid-cols-4">
              {apiMode ? (
                <>
                  <Field label={labels.type}>
                    <select
                      className={inputClassName}
                      value={selectedOrder.type}
                      onChange={(e) => onUpdatePending("type", e.target.value)}
                    >
                      {(["dine_in", "takeaway", "delivery"] as const).map(
                        (type) => (
                          <option key={type} value={type}>
                            {labels[type]}
                          </option>
                        ),
                      )}
                    </select>
                  </Field>
                  {selectedOrder.type === "dine_in" && (
                    <Field label={labels.tableId}>
                      <select
                        aria-label={labels.tableId}
                        className={inputClassName}
                        value={selectedOrder.tableId ?? ""}
                        disabled={!tables.length}
                        onChange={(e) =>
                          onUpdatePending("tableId", e.target.value)
                        }
                      >
                        <option value="" disabled>
                          {labels.select}
                        </option>
                        {tables.map((table) => (
                          <option key={table.id} value={table.id}>
                            {table.tableNumber} · {table.capacity}{" "}
                            {labels.seats}
                          </option>
                        ))}
                      </select>
                      {!tables.length && <p role="status">{labels.noTables}</p>}
                    </Field>
                  )}
                  <Field label={labels.customerPhone}>
                    <input
                      className={inputClassName}
                      type="tel"
                      value={selectedOrder.phone ?? ""}
                      onChange={(e) => onUpdatePending("phone", e.target.value)}
                    />
                  </Field>
                  {selectedOrder.type === "delivery" && (
                    <Field label={labels.customerAddress}>
                      <input
                        className={inputClassName}
                        value={selectedOrder.address ?? ""}
                        onChange={(e) =>
                          onUpdatePending("address", e.target.value)
                        }
                      />
                    </Field>
                  )}
                </>
              ) : (
                <Field label={t("Mesa")}>
                  <input
                    className={inputClassName}
                    onChange={(event) =>
                      isPendingOrder
                        ? onUpdatePending("table", event.target.value)
                        : onUpdate(
                            selectedOrder.id,
                            "table",
                            event.target.value,
                          )
                    }
                    value={selectedOrder.table}
                  />
                </Field>
              )}
              <Field label={t("Cliente")}>
                <input
                  className={inputClassName}
                  onChange={(event) =>
                    isPendingOrder
                      ? onUpdatePending("customer", event.target.value)
                      : onUpdate(
                          selectedOrder.id,
                          "customer",
                          event.target.value,
                        )
                  }
                  value={selectedOrder.customer}
                />
              </Field>
              {!apiMode && (
                <Field label={t("Total")}>
                  <input
                    className={inputClassName}
                    onChange={(event) =>
                      isPendingOrder
                        ? onUpdatePending("total", event.target.value)
                        : onUpdate(
                            selectedOrder.id,
                            "total",
                            event.target.value,
                          )
                    }
                    value={selectedOrder.total}
                  />
                </Field>
              )}
              <Field label={t("Notas")}>
                <input
                  className={inputClassName}
                  onChange={(event) =>
                    isPendingOrder
                      ? onUpdatePending("notes", event.target.value)
                      : onUpdate(selectedOrder.id, "notes", event.target.value)
                  }
                  value={selectedOrder.notes}
                />
              </Field>
            </div>
          ) : null}

          {canEdit && !selectedIsOnline && (!apiMode || isPendingOrder) ? (
            <div className="mt-6">
              <p className="text-sm font-bold uppercase tracking-[0.14em] text-[#e8b45f]">
                <T>Platos del pedido</T>
              </p>
              <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {dishes
                  .filter((dish) => dish.available)
                  .map((dish) => {
                    const dishKey = getEditableDishKey(dish);
                    const orderLine = getOrderLines(selectedOrder, dishes).find(
                      (currentOrderLine) =>
                        currentOrderLine.dishKey === dishKey,
                    );

                    return (
                      <div
                        className="grid gap-3 rounded-sm border border-white/10 bg-zinc-950/60 p-3 text-sm font-semibold text-zinc-200 sm:grid-cols-[1fr_90px]"
                        key={dishKey}
                      >
                        <span>{t(dish.name)}</span>
                        <input
                          className="w-full rounded-sm border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none transition focus:border-[#e8b45f]"
                          aria-label={`${t("Cantidad")} ${t(dish.name)}`}
                          max={apiMode ? 99 : undefined}
                          min="0"
                          onChange={(event) =>
                            isPendingOrder
                              ? onUpdatePendingDishQuantity(
                                  dish,
                                  Number(event.target.value),
                                )
                              : onUpdateDishQuantity(
                                  selectedOrder.id,
                                  dish,
                                  Number(event.target.value),
                                )
                          }
                          type="number"
                          value={orderLine?.quantity ?? 0}
                        />
                      </div>
                    );
                  })}
              </div>
            </div>
          ) : null}

          {apiMode && !isPendingOrder && (
            <div className="mt-6 grid gap-4 xl:grid-cols-2">
              {selectedOrder.apiItems?.map((line, index) => (
                <article
                  key={index}
                  className="rounded-sm border border-white/10 bg-zinc-950/55 p-4"
                >
                  <h5 className="font-display text-2xl font-bold">
                    {line.name}
                  </h5>
                  <p className="mt-2 text-sm font-bold text-[#e8b45f]">
                    {line.quantity}x ·{" "}
                    {new Intl.NumberFormat("es-CO", {
                      style: "currency",
                      currency: "COP",
                      minimumFractionDigits: 0,
                      maximumFractionDigits: 2,
                    }).format(Number(line.unitPrice))}
                  </p>
                  {line.removedIngredients.length > 0 && (
                    <p className="mt-3">
                      {t("Sin ")}
                      {line.removedIngredients.join(", ")}
                    </p>
                  )}
                  {line.notes && <p className="mt-3">{line.notes}</p>}
                  {canViewRecipe && (
                    <p className="mt-3 whitespace-pre-wrap">
                      {dishes.find((dish) => dish.id === line.itemId)?.recipe}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
          <div className="mt-6 grid gap-4 xl:grid-cols-2">
            {(!apiMode || isPendingOrder) &&
              selectedOrderDishes.map((dish) => {
                const dishKey = getEditableDishKey(dish);
                const orderLine = getOrderLines(selectedOrder, dishes).find(
                  (currentOrderLine) => currentOrderLine.dishKey === dishKey,
                );
                const removedIngredients =
                  selectedOrder.removedIngredientsByDish?.[dishKey] ?? [];
                const recipeSupplies = getDishRecipeSupplies(dish);

                return (
                  <article
                    className="rounded-sm border border-white/10 bg-zinc-950/55 p-4"
                    key={dishKey}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h5 className="font-display text-2xl font-bold">
                          {t(dish.name)}
                        </h5>
                        <p className="mt-2 text-sm font-bold text-[#e8b45f]">
                          {orderLine?.quantity ?? 1}x · {dish.price}
                        </p>
                      </div>
                      {removedIngredients.length > 0 ? (
                        <span className="rounded-sm border border-[#e8b45f]/60 px-3 py-2 text-xs font-bold uppercase tracking-[0.1em] text-[#e8b45f]">
                          <T>Con cambios</T>
                        </span>
                      ) : null}
                    </div>

                    {canViewRecipe ? (
                      <div className="mt-4 rounded-sm border border-white/10 bg-black/25 p-4">
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#e8b45f]">
                          <T>Receta cocina</T>
                        </p>
                        <p className="mt-2 leading-7 text-zinc-300">
                          {getDishRecipe(dish)}
                        </p>
                      </div>
                    ) : null}

                    {recipeSupplies.length > 0 ? (
                      <div className="mt-4">
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#e8b45f]">
                          <T>Insumos y opciones</T>
                        </p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {recipeSupplies.map((recipeSupply) => {
                            const ingredient = recipeSupply.supplyName;
                            const isRemoved =
                              removedIngredients.includes(ingredient);

                            return (
                              <label
                                className={`flex items-center gap-3 rounded-sm border p-3 text-sm font-semibold ${
                                  isRemoved
                                    ? "border-[#e8b45f] bg-[#333333] text-white"
                                    : "border-white/10 bg-black/20 text-zinc-300"
                                }`}
                                key={`${ingredient}-${recipeSupply.quantity}-${recipeSupply.unit}`}
                              >
                                <input
                                  checked={isRemoved}
                                  className="h-5 w-5 accent-[#e8b45f]"
                                  disabled={
                                    !canEdit ||
                                    selectedIsOnline ||
                                    (apiMode && !isPendingOrder)
                                  }
                                  onChange={(event) =>
                                    isPendingOrder
                                      ? onTogglePendingRemovedIngredient(
                                          dish,
                                          ingredient,
                                          event.target.checked,
                                        )
                                      : onToggleRemovedIngredient(
                                          selectedOrder.id,
                                          dish,
                                          ingredient,
                                          event.target.checked,
                                        )
                                  }
                                  type="checkbox"
                                />
                                <T>Sin </T>
                                {ingredient}
                                <span className="ml-auto text-xs text-zinc-500">
                                  {recipeSupply.quantity} {recipeSupply.unit}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
          </div>
        </div>
      ) : (
        <p className="mt-6 rounded-sm border border-white/10 bg-black/25 p-5 text-zinc-300">
          <T>No hay pedidos creados.</T>
        </p>
      )}
    </Panel>
  );
}

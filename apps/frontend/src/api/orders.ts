import { request } from "./client";
export type ApiOrderStatus =
  "queued" | "preparing" | "ready" | "completed" | "cancelled";
export const transitions: Record<ApiOrderStatus, ApiOrderStatus[]> = {
  queued: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};
export interface CreateOrder {
  type: "dine_in" | "takeaway" | "delivery";
  tableId?: number;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  items: {
    itemId: number;
    quantity: number;
    notes?: string;
    modifications?: { recipeId: number }[];
  }[];
}
export interface CreatedOrder {
  id: number;
  total: string;
  orderDate: string;
  status: ApiOrderStatus;
}
export function createOrder(data: CreateOrder) {
  return submitOrder("orders", data);
}

export function createOnlineOrder(
  data: Pick<CreateOrder, "customerAddress"> & {
    type: "takeaway" | "delivery";
    customerName: string;
    customerPhone: string;
    items: Pick<
      CreateOrder["items"][number],
      "itemId" | "quantity" | "notes"
    >[];
  },
) {
  return submitOrder("orders/online", data);
}

function submitOrder(path: string, data: CreateOrder) {
  return request<CreatedOrder>(path, { method: "POST", body: data }).then(
    (order) => {
      if (
        !Number.isSafeInteger(order.id) ||
        typeof order.total !== "string" ||
        !Number.isFinite(Number(order.total)) ||
        typeof order.orderDate !== "string"
      )
        throw new Error("Invalid order response");
      return order;
    },
  );
}
export const updateOrderStatus = (id: number, status: ApiOrderStatus) =>
  request(`orders/${id}/status`, { method: "PATCH", body: { status } });
export const deleteCancelledOrder = (id: number) =>
  request<void>(`orders/${id}`, { method: "DELETE" });

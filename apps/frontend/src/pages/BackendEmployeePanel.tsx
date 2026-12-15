import { UserAccessManagement } from "../features/employee-panel/UserAccessManagement";
import { useOptionalAuth } from "../auth/AuthProvider";
import { EnrollEmployee } from "../features/employee-panel/EnrollEmployee";
import { TablesManagement } from "../features/employee-panel/TablesManagement";
import { T, t, useLocale } from "../i18n";
import { lazy, Suspense, useState } from "react";
import { EmployeeCommunity } from "../features/employee-panel/EmployeeCommunity";
import { useEmployeeSocialCopy } from "../features/employee-panel/employeeSocialCopy";
import type { NavigationHandlers } from "../navigation";
import { Button } from "../components/ui/controls";
import {
  MenuManagement,
  SuppliesManagement,
  OrdersManagement,
  TabButton,
} from "../features/employee-panel/EmployeePanelSections";
import { useConnectedPanel } from "../features/employee-panel/useConnectedPanel";
import { ConnectedEmployeeChat } from "../features/employee-panel/ConnectedEmployeeChat";
import type { EmployeeSession } from "../mocks/employeePanel";
import { useAuth } from "../auth/AuthProvider";
import { useAuthCopy } from "../auth/authCopy";
import { AuthPage } from "./AuthPage";
import { employeeNotificationsPath, navigateTo } from "../navigation";
import { notificationCopy } from "../features/notificationCopy";

const EmployeeNotifications = lazy(
  () => import("../features/employee-panel/EmployeeNotifications"),
);

export function BackendEmployeePanel({
  navigate,
  showNotifications = false,
}: Partial<Pick<NavigationHandlers, "navigate">> & {
  showNotifications?: boolean;
}) {
  const auth = useAuth();
  const copy = useAuthCopy();
  const go =
    navigate ??
    ((path, event) => {
      event.preventDefault();
      navigateTo(path);
    });
  if (auth.status === "loading")
    return (
      <section className="px-5 py-36" role="status">
        {copy.loading}
      </section>
    );
  if (!auth.user) return <AuthPage mode="login" navigate={go} />;
  if (!auth.user.staff)
    return (
      <section className="mx-auto max-w-xl px-5 py-36">
        <h1 className="font-display text-4xl">{copy.noAccess}</h1>
        <a
          className="mt-6 inline-flex text-[#e8b45f] underline"
          href="/cuenta"
          onClick={(e) => go("/cuenta", e)}
        >
          {copy.account}
        </a>
      </section>
    );
  const { staff } = auth.user;
  const session: EmployeeSession = {
    userId: Number(auth.user.id),
    email: auth.user.email,
    name: staff.name,
    employeeId: staff.employeeId,
    restaurantId: staff.restaurantId,
    role: staff.role,
    roleLabel: staff.roleLabel,
  };
  return (
    <ConnectedEmployeePanel
      key={
        auth.user.id +
        ":" +
        staff.employeeId +
        ":" +
        staff.restaurantId +
        ":" +
        staff.role
      }
      session={session}
      navigate={go}
      showNotifications={showNotifications}
      onLogout={auth.logout}
      logoutBusy={auth.busy}
    />
  );
}
// Exported for isolated integration tests; all app routes use BackendEmployeePanel above.
export function ConnectedEmployeePanel({
  navigate,
  session,
  onLogout,
  logoutBusy = false,
  showNotifications = false,
}: Pick<NavigationHandlers, "navigate"> & {
  session: EmployeeSession;
  onLogout: () => void | Promise<void>;
  logoutBusy?: boolean;
  showNotifications?: boolean;
}) {
  const locale = useLocale();
  const authCopy = useAuthCopy();
  const notifications = notificationCopy[locale];
  const [employeeRevision, setEmployeeRevision] = useState(0);
  const accountAuth = useOptionalAuth();
  const socialCopy = useEmployeeSocialCopy();
  const [chatUserId, setChatUserId] = useState<number>();
  const [profileUserId, setProfileUserId] = useState<number>();
  const {
    labels,
    activeTab: panelTab,
    setActiveTab: setPanelTab,
    data,
    sections,
    dishes,
    orders,
    supplies,
    inventory,
    employees,
    isAdmin,
    canViewMenu,
    canAddOrders,
    loading,
    busy,
    error,
    saveMessage,
    refresh,
    draft,
    isCreatingDish,
    selectedDishKey,
    galleryKeys,
    selectDish,
    startNewDish,
    updateDraft,
    saveDish,
    deleteDish,
    toggleGalleryDish,
    addSupply,
    addInventory,
    updateSupply,
    updateInventoryItem,
    saveSupply,
    saveInventory,
    deleteSupply,
    deleteInventoryItem,
    pendingOrder,
    selectedOrderId,
    setSelectedOrderId,
    addOrder,
    confirmPendingOrder,
    cancelPendingOrder,
    updatePendingOrder,
    updatePendingOrderDishQuantity,
    togglePendingRemovedIngredient,
    updateOrder,
    removeCancelledOrder,
    saveTable,
  } = useConnectedPanel(session);
  const activeTab = showNotifications ? "notifications" : panelTab;
  const [logoutErrorTab, setLogoutErrorTab] = useState<typeof activeTab>();

  async function logout() {
    setLogoutErrorTab(undefined);
    try {
      await onLogout();
    } catch {
      setLogoutErrorTab(activeTab);
    }
  }

  function setActiveTab(tab: typeof activeTab) {
    if (busy || tab === activeTab) return;
    if (tab === "notifications") {
      navigateTo(employeeNotificationsPath);
      return;
    }
    setPanelTab(tab);
    if (showNotifications) navigateTo("/empleados");
  }

  return (
    <section className="min-h-screen bg-[linear-gradient(180deg,#242424_0%,#242424_48%,#242424_100%)] px-4 pb-20 pt-28 sm:px-6 lg:pt-32">
      <div className="mx-auto max-w-[1500px]">
        <div className="grid gap-7 lg:grid-cols-[320px_1fr] xl:grid-cols-[340px_1fr]">
          <aside className="rounded-md border border-[#e8b45f]/25 bg-[linear-gradient(180deg,#333333_0%,#242424_100%)] p-6 shadow-2xl shadow-black/35 lg:sticky lg:top-28 lg:self-start">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e8b45f]">
              {authCopy.staff}
            </p>
            <h1 className="mt-3 whitespace-normal break-normal font-display text-[1.7rem] font-bold leading-tight tracking-[0.015em] text-white xl:text-3xl">
              {t(session.name)}
            </h1>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-[#e8b45f]">
              <T>Rol: </T>
              {session.roleLabel ?? t(session.role)}
            </p>
            <div className="mt-6 grid gap-2">
              {canViewMenu ? (
                <>
                  <TabButton
                    active={activeTab === "menu"}
                    label={t("Menu")}
                    onClick={() => setActiveTab("menu")}
                  />
                </>
              ) : null}
              {isAdmin ? (
                <TabButton
                  active={activeTab === "employees"}
                  label={t("Empleados")}
                  onClick={() => setActiveTab("employees")}
                />
              ) : null}
              <TabButton
                active={activeTab === "supplies"}
                label={t("Insumos")}
                onClick={() => setActiveTab("supplies")}
              />
              <TabButton
                active={activeTab === "inventory"}
                label={t("Inventario")}
                onClick={() => setActiveTab("inventory")}
              />
              <TabButton
                active={activeTab === "orders"}
                label={t("Pedidos")}
                onClick={() => setActiveTab("orders")}
              />
              <TabButton
                active={activeTab === "chat"}
                label={t("Chat")}
                onClick={() => setActiveTab("chat")}
              />
              <TabButton
                active={activeTab === "community"}
                label={socialCopy.title}
                onClick={() => setActiveTab("community")}
              />
              <TabButton
                active={showNotifications}
                label={notifications.title}
                onClick={() => setActiveTab("notifications")}
              />
            </div>
            <a
              className="mt-5 block text-center text-[#e8b45f] underline"
              href="/cuenta"
              onClick={(event) => navigate("/cuenta", event)}
            >
              {
                { es: "Mi perfil", en: "My profile", pt: "O meu perfil" }[
                  locale
                ]
              }
            </a>
            <div className="mt-6 grid gap-3 border-t border-white/10 pt-6">
              {isAdmin ? (
                <a
                  className="inline-flex justify-center rounded-sm border border-[#e8b45f] bg-black/15 px-4 py-3 text-sm font-bold uppercase tracking-[0.1em] text-[#e8b45f] transition hover:bg-[#e8b45f] hover:text-zinc-950"
                  href="/menu"
                  onClick={(event) => navigate("/menu", event)}
                >
                  <T>Ver carta</T>
                </a>
              ) : null}
              <button
                className="rounded-sm border border-white/15 bg-black/15 px-4 py-3 text-sm font-bold uppercase tracking-[0.1em] text-zinc-300 transition hover:bg-white/10"
                onClick={() => void logout()}
                disabled={busy || logoutBusy}
                type="button"
              >
                <T>Salir</T>
              </button>
            </div>
          </aside>

          <div>
            <div className="rounded-md border border-white/10 bg-[#333333] p-5 shadow-2xl shadow-black/30 sm:p-7">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#e8b45f]">
                <T>Panel de empleados</T>
              </p>
              <h2 className="mt-3 font-display text-4xl font-bold tracking-[0.035em] sm:text-6xl">
                <T>Gestion interna del asadero</T>
              </h2>
              <p className="mt-5 max-w-3xl text-lg leading-9 text-zinc-300">
                {authCopy.panelIntro}
              </p>
            </div>

            {showNotifications ? (
              <Suspense fallback={<p role="status">{notifications.loading}</p>}>
                <EmployeeNotifications />
              </Suspense>
            ) : (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button
                  variant="secondary"
                  disabled={busy || loading}
                  onClick={() => void refresh()}
                >
                  {labels.retry}
                </Button>
                {loading && <p role="status">{labels.load}…</p>}
                {saveMessage && (
                  <p role="status" className="text-green-200">
                    {saveMessage}
                  </p>
                )}
              </div>
            )}
            {logoutErrorTab === activeTab && (
              <p role="alert" className="mt-4 text-red-200">
                {authCopy.logoutError}
              </p>
            )}
            {!showNotifications && error && (
              <p
                role="alert"
                className="mt-4 rounded border border-red-400/40 bg-red-950/20 p-4 text-red-200"
              >
                {error}
              </p>
            )}
            <fieldset
              hidden={showNotifications}
              disabled={busy || loading}
              className="min-w-0"
            >
              {activeTab === "menu" && canViewMenu ? (
                <MenuManagement
                  apiMode
                  units={data.units}
                  canEdit={isAdmin}
                  dishes={dishes}
                  draft={draft}

                  galleryKeys={galleryKeys}
                  isCreatingDish={isCreatingDish}
                  saveDish={saveDish}
                  saveMessage=""
                  sections={sections}
                  selectedDishKey={selectedDishKey}
                  selectDish={selectDish}
                  startNewDish={startNewDish}
                  supplies={supplies}
                  deleteDish={deleteDish}

                  toggleGalleryDish={toggleGalleryDish}
                  updateDraft={updateDraft}
                />
              ) : null}

              {activeTab === "employees" && isAdmin && (
                <>
                  <EnrollEmployee
                    positions={data.positions}
                    onSaved={async () => {
                      await refresh();
                      setEmployeeRevision((v) => v + 1);
                    }}
                  />
                  <UserAccessManagement
                    key={employeeRevision}
                    positions={data.positions}
                    currentUserId={session.userId!}
                    onSessionChanged={async () => {
                      await accountAuth?.refresh();
                    }}
                    onChanged={refresh}
                  />
                </>
              )}
              {activeTab === "supplies" ? (
                <SuppliesManagement
                  apiMode
                  units={data.units}
                  addLabel={t("Anadir insumo")}
                  canEdit={isAdmin}
                  description={labels.stockNote}
                  emptyReadOnlyMessage={t(
                    "Vista de consulta para empleados: puedes revisar existencias, costos y minimos, pero la edicion queda para administracion.",
                  )}
                  itemNameLabel={t("Insumo")}
                  items={supplies}
                  onAdd={addSupply}
                  onSave={saveSupply}
                  onDelete={deleteSupply}
                  onUpdate={updateSupply}
                  title={t("Gestion de insumos")}
                />
              ) : null}

              {activeTab === "inventory" ? (
                <SuppliesManagement
                  apiMode
                  units={data.units}
                  addLabel={t("Anadir inventario")}
                  canEdit={isAdmin}
                  description={t(
                    "Inventario en bruto o pendiente de preparar. Por ahora es una lista independiente y no se conecta con recetas, pedidos ni descuentos de stock.",
                  )}
                  emptyReadOnlyMessage={t(
                    "Vista de consulta: este inventario todavia no afecta pedidos ni insumos preparados.",
                  )}
                  itemNameLabel={t("Articulo")}
                  items={inventory}
                  onAdd={addInventory}
                  onSave={saveInventory}
                  onDelete={deleteInventoryItem}
                  onUpdate={updateInventoryItem}
                  title={t("Inventario")}
                />
              ) : null}

              {activeTab === "orders" && isAdmin && (
                <TablesManagement tables={data.tables} onSave={saveTable} />
              )}
              {activeTab === "orders" ? (
                <OrdersManagement
                  tables={data.tables}
                  apiMode
                  canEdit={canAddOrders}
                  canViewRecipe={canViewMenu}
                  dishes={dishes}
                  onAdd={addOrder}
                  onCancelPending={cancelPendingOrder}
                  onConfirmPending={confirmPendingOrder}
                  onDelete={(id) => updateOrder(id, "status", "cancelled")}
                  onRemoveCancelled={isAdmin ? removeCancelledOrder : undefined}
                  onSelect={setSelectedOrderId}
                  onTogglePendingRemovedIngredient={
                    togglePendingRemovedIngredient
                  }
                  onToggleRemovedIngredient={() => {}}
                  onUpdate={updateOrder}
                  onUpdateDishQuantity={() => {}}
                  onUpdatePending={updatePendingOrder}
                  onUpdatePendingDishQuantity={updatePendingOrderDishQuantity}
                  orders={orders}
                  pendingOrder={pendingOrder}
                  selectedOrderId={selectedOrderId}
                />
              ) : null}

              {activeTab === "chat" ? (
                <ConnectedEmployeeChat
                  employees={employees}
                  session={session}
                  initialUserId={chatUserId}
                  onViewProfile={(userId) => {
                    setProfileUserId(userId);
                    setActiveTab("community");
                  }}
                />
              ) : null}
              {activeTab === "community" ? (
                <EmployeeCommunity
                  navigate={navigate}
                  currentUserId={session.userId!}
                  initialProfileUserId={profileUserId}
                  onOpenChat={(userId) => {
                    setChatUserId(userId);
                    setActiveTab("chat");
                  }}
                />
              ) : null}
            </fieldset>
          </div>
        </div>
      </div>
    </section>
  );
}

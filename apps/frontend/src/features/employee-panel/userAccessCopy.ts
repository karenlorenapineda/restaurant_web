import { useLocale } from "../../i18n";
const copy = {
  es: {
    employeeDeactivateNote:
      "Desactiva el acceso al panel del empleado; su cuenta pública sigue disponible.",
    phone: "Teléfono",
    position: "Puesto",
    employeeDeactivate: "Desactivar empleado",
    title: "Empleados",
    intro:
      "Gestiona las cuentas de empleados de este restaurante. Para incorporar a alguien, utiliza Dar acceso a un empleado en Empleados.",
    search: "Buscar por nombre o correo",
    refresh: "Actualizar cuentas",
    loading: "Cargando cuentas…",
    empty: "No hay cuentas que coincidan.",
    view: "Gestionar cuenta",
    details: "Datos de la cuenta",
    email: "Correo de acceso",
    emailNote:
      "El correo identifica la cuenta de acceso y no se modifica aquí.",
    first: "Nombre",
    last: "Apellidos",
    save: "Guardar datos",
    role: "Permisos",
    admin: "Administración",
    staff: "Sala",
    kitchen: "Cocina",
    unknown: "Sin acceso reconocido",
    changeRole: "Cambiar permisos",
    transfer: "Transferir mi administración",
    transferNote:
      "La persona elegida será administradora y tú pasarás a Sala. Se cerrarán las sesiones de ambos; tendréis que volver a entrar.",
    block: "Bloquear cuenta",
    activate: "Desbloquear cuenta",
    remove: "Dar de baja la cuenta",
    restore: "Restaurar cuenta",
    restoreNote:
      "Se conserva el historial. La restauración devuelve acceso de Sala y mantiene al empleado de baja hasta que lo reactives.",
    employeeActivate: "Reactivar empleado",
    employeeInactive: "Empleado de baja",
    active: "Cuenta habilitada",
    blocked: "Cuenta bloqueada",
    deleted: "Cuenta dada de baja",
    protected:
      "Es el último administrador activo. No puede perder sus permisos ni darse de baja.",
    confirm: "Revisar cambio",
    apply: "Confirmar cambio",
    cancel: "Cancelar",
    roleNote:
      "Los permisos se comprueban en el servidor. Cambiar el rol cierra las sesiones de esa cuenta; deberá volver a entrar.",
    blockNote:
      "El bloqueo impide iniciar sesión, también en Mi cuenta, y cierra las sesiones abiertas.",
    deleteNote:
      "La baja bloquea la cuenta y desactiva al empleado. Conserva pedidos, mensajes e historial; puedes restaurarla.",
    activateNote:
      "La cuenta podrá iniciar sesión de nuevo. El estado de su empleado se gestiona por separado.",
    employeeNote: "El empleado volverá a acceder al panel con el rol asignado.",
    saved: "Cambios guardados.",
    error:
      "No se pudo completar el cambio. Actualiza las cuentas e inténtalo de nuevo.",
    conflict:
      "La operación ya no es válida o dejaría el restaurante sin administrador. Actualiza las cuentas antes de continuar.",
  },
  en: {
    employeeDeactivateNote:
      "Disables employee panel access; the public account remains available.",
    phone: "Phone",
    position: "Position",
    employeeDeactivate: "Deactivate employee",
    title: "Employees",
    intro:
      "Manage employee accounts at this restaurant. To add someone, use Give an employee access under Employees.",
    search: "Search by name or email",
    refresh: "Refresh accounts",
    loading: "Loading accounts…",
    empty: "No matching accounts.",
    view: "Manage account",
    details: "Account details",
    email: "Login email",
    emailNote:
      "The email identifies the sign-in account and cannot be edited here.",
    first: "First name",
    last: "Last name",
    save: "Save details",
    role: "Permissions",
    admin: "Administration",
    staff: "Floor staff",
    kitchen: "Kitchen",
    unknown: "No recognized access",
    changeRole: "Change permissions",
    transfer: "Transfer my administration",
    transferNote:
      "The selected person becomes an administrator and you become floor staff. Both accounts must sign in again.",
    block: "Block account",
    activate: "Unblock account",
    remove: "Deactivate account",
    restore: "Restore account",
    restoreNote:
      "History is preserved. Restoration assigns floor staff access and leaves the employee inactive until explicitly reactivated.",
    employeeActivate: "Reactivate employee",
    employeeInactive: "Employee inactive",
    active: "Account enabled",
    blocked: "Account blocked",
    deleted: "Account deactivated",
    protected:
      "This is the last active administrator. Their permissions and active status are protected.",
    confirm: "Review change",
    apply: "Confirm change",
    cancel: "Cancel",
    roleNote:
      "The server enforces permissions. Changing a role closes that account’s sessions; they must sign in again.",
    blockNote:
      "Blocking prevents sign-in, including My account, and closes open sessions.",
    deleteNote:
      "Deactivation blocks the account and disables the employee. Orders, messages and history are preserved; restoration remains possible.",
    activateNote:
      "The account can sign in again. Employee status is managed separately.",
    employeeNote:
      "The employee can access the panel again with their assigned role.",
    saved: "Changes saved.",
    error: "The change failed. Refresh accounts and try again.",
    conflict:
      "This operation is no longer valid or would leave the restaurant without an administrator. Refresh accounts before continuing.",
  },
  pt: {
    employeeDeactivateNote:
      "Desativa o acesso ao painel; a conta pública continua disponível.",
    phone: "Telefone",
    position: "Cargo",
    employeeDeactivate: "Desativar funcionário",
    title: "Funcionários",
    intro:
      "Faça a gestão das contas dos funcionários deste restaurante. Para adicionar alguém, utilize Dar acesso a um funcionário em Funcionários.",
    search: "Procurar por nome ou email",
    refresh: "Atualizar contas",
    loading: "A carregar contas…",
    empty: "Não há contas correspondentes.",
    view: "Gerir conta",
    details: "Dados da conta",
    email: "Email de acesso",
    emailNote:
      "O email identifica a conta de acesso e não pode ser alterado aqui.",
    first: "Nome",
    last: "Apelido",
    save: "Guardar dados",
    role: "Permissões",
    admin: "Administração",
    staff: "Sala",
    kitchen: "Cozinha",
    unknown: "Sem acesso reconhecido",
    changeRole: "Alterar permissões",
    transfer: "Transferir a minha administração",
    transferNote:
      "A pessoa escolhida será administradora e passará a Sala. As duas contas terão de iniciar sessão novamente.",
    block: "Bloquear conta",
    activate: "Desbloquear conta",
    remove: "Desativar conta",
    restore: "Restaurar conta",
    restoreNote:
      "O histórico é conservado. A restauração atribui acesso de Sala e mantém o funcionário inativo até o reativar.",
    employeeActivate: "Reativar funcionário",
    employeeInactive: "Funcionário inativo",
    active: "Conta habilitada",
    blocked: "Conta bloqueada",
    deleted: "Conta desativada",
    protected:
      "É o último administrador ativo. As suas permissões e o estado ativo estão protegidos.",
    confirm: "Rever alteração",
    apply: "Confirmar alteração",
    cancel: "Cancelar",
    roleNote:
      "As permissões são verificadas pelo servidor. Alterar a função encerra as sessões dessa conta; deverá iniciar sessão novamente.",
    blockNote:
      "O bloqueio impede iniciar sessão, incluindo A minha conta, e encerra as sessões abertas.",
    deleteNote:
      "A desativação bloqueia a conta e desativa o funcionário. Conserva pedidos, mensagens e histórico; pode restaurá-la.",
    activateNote:
      "A conta poderá iniciar sessão novamente. O estado do funcionário é gerido separadamente.",
    employeeNote:
      "O funcionário voltará a aceder ao painel com a função atribuída.",
    saved: "Alterações guardadas.",
    error:
      "Não foi possível concluir a alteração. Atualize as contas e tente novamente.",
    conflict:
      "A operação já não é válida ou deixaria o restaurante sem administrador. Atualize as contas antes de continuar.",
  },
};
export function useUserAccessCopy() {
  return copy[useLocale()];
}

import { useRef, useState } from "react";
import { useLocale } from "../../i18n";
import { request, ApiError } from "../../api/client";
import { Button, Input, Select } from "../../components/ui/controls";
import { Field, Panel } from "./shared";
import type { PositionOption } from "../../api/employeePanel";
const texts = {
  es: [
    "Dar acceso a un empleado",
    "La persona debe iniciar sesión con Google antes de buscar su correo.",
    "Correo de Google",
    "Buscar cuenta",
    "Cuenta verificada encontrada",
    "Nombre",
    "Apellidos",
    "Puesto",
    "Acceso",
    "Sala",
    "Cocina",
    "Guardar empleado",
    "Empleado añadido. Ya puede entrar al panel al recargar la página.",
    "No hay una cuenta Google verificada disponible con ese correo. Puede que ya tenga empleado asignado.",
    "No se pudo completar la operación. Inténtalo de nuevo.",
    "Selecciona un puesto",
  ],
  en: [
    "Give an employee access",
    "The person must sign in with Google before you search for their email.",
    "Google email",
    "Find account",
    "Verified account found",
    "First name",
    "Last name",
    "Position",
    "Access",
    "Floor staff",
    "Kitchen",
    "Save employee",
    "Employee added. They can reload the page to enter the panel.",
    "No verified Google account is available for that email. An employee may already be assigned.",
    "The operation failed. Please try again.",
    "Select a position",
  ],
  pt: [
    "Dar acesso a um funcionário",
    "A pessoa deve iniciar sessão com Google antes de procurar o seu email.",
    "Email do Google",
    "Procurar conta",
    "Conta verificada encontrada",
    "Nome",
    "Apelido",
    "Cargo",
    "Acesso",
    "Sala",
    "Cozinha",
    "Guardar funcionário",
    "Funcionário adicionado. Pode atualizar a página para entrar no painel.",
    "Não há uma conta Google verificada disponível com esse email. Pode já ter um funcionário associado.",
    "Não foi possível concluir a operação. Tente novamente.",
    "Selecione um cargo",
  ],
} as const;
export function EnrollEmployee({
  positions,
  onSaved,
}: {
  positions: PositionOption[];
  onSaved: () => Promise<void>;
}) {
  const copy = texts[useLocale()];
  const [email, setEmail] = useState(""),
    [found, setFound] = useState<string>(),
    [firstName, setFirstName] = useState(""),
    [lastName, setLastName] = useState(""),
    [positionId, setPosition] = useState(""),
    [role, setRole] = useState("staff"),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<"saved" | "missing" | "error">();
  const lock = useRef(false);
  async function run(save: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      if (save) {
        if (!firstName.trim() || !lastName.trim()) throw Error("Invalid name");
        await request("employee-social/accounts/enroll", {
          method: "POST",
          body: {
            email: found,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            positionId: Number(positionId),
            role,
          },
        });
        setFound(undefined);
        setEmail("");
        setFirstName("");
        setLastName("");
        setPosition("");
        setMessage("saved");
        await onSaved();
      } else {
        setFound(undefined);
        const account = await request<{ email: string }>(
          "employee-social/accounts/find",
          { method: "POST", body: { email } },
        );
        setFound(account.email);
      }
    } catch (error) {
      setMessage(
        error instanceof ApiError && error.status === 404 ? "missing" : "error",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Panel className="mt-6">
      <h3 className="font-display text-3xl font-bold">{copy[0]}</h3>
      <p className="my-4 text-zinc-400">{copy[1]}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(false);
        }}
      >
        <fieldset disabled={busy}>
          <Field label={copy[2]}>
            <Input
              type="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFound(undefined);
                setMessage(undefined);
              }}
            />
          </Field>
          <Button type="submit" loading={busy}>
            {copy[3]}
          </Button>
        </fieldset>
      </form>
      {found && (
        <form
          className="mt-5"
          onSubmit={(e) => {
            e.preventDefault();
            void run(true);
          }}
        >
          <p role="status">
            {copy[4]}: {found}
          </p>
          <fieldset disabled={busy} className="my-4 grid gap-4 sm:grid-cols-2">
            <Field label={copy[5]}>
              <Input
                required
                maxLength={255}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </Field>
            <Field label={copy[6]}>
              <Input
                required
                maxLength={255}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </Field>
            <Field label={copy[7]}>
              <Select
                required
                value={positionId}
                onChange={(e) => setPosition(e.target.value)}
              >
                <option value="">{copy[15]}</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={copy[8]}>
              <Select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="staff">{copy[9]}</option>
                <option value="kitchen">{copy[10]}</option>
              </Select>
            </Field>
            <Button type="submit" loading={busy}>
              {copy[11]}
            </Button>
          </fieldset>
        </form>
      )}
      {message && (
        <p className="mt-4" role={message === "saved" ? "status" : "alert"}>
          {copy[message === "saved" ? 12 : message === "missing" ? 13 : 14]}
        </p>
      )}
    </Panel>
  );
}

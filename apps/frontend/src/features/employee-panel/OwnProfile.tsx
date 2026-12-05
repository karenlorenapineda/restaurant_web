import { DefaultAvatar } from "../../components/ui/DefaultAvatar";
import { useEffect, useRef, useState } from "react";
import { request } from "../../api/client";
import { useLocale } from "../../i18n";
import { Button, Input } from "../../components/ui/controls";
import { Field } from "./shared";
const texts = {
  es: [
    "Mi perfil",
    "Nombre",
    "Apellidos",
    "Teléfono",
    "Correo",
    "Puesto",
    "Permisos",
    "Restaurante",
    "Fecha de incorporación",
    "Fecha de nacimiento",
    "Guardar perfil",
    "Perfil actualizado.",
    "No se pudo cargar o guardar el perfil. Inténtalo de nuevo.",
    "Cargando perfil…",
    "Reintentar",
  ],
  en: [
    "My profile",
    "First name",
    "Last name",
    "Phone",
    "Email",
    "Position",
    "Permissions",
    "Restaurant",
    "Hire date",
    "Birth date",
    "Save profile",
    "Profile updated.",
    "Could not load or save the profile. Try again.",
    "Loading profile…",
    "Retry",
  ],
  pt: [
    "O meu perfil",
    "Nome",
    "Apelido",
    "Telefone",
    "Email",
    "Cargo",
    "Permissões",
    "Restaurante",
    "Data de admissão",
    "Data de nascimento",
    "Guardar perfil",
    "Perfil atualizado.",
    "Não foi possível carregar ou guardar o perfil. Tente novamente.",
    "A carregar perfil…",
    "Tentar novamente",
  ],
} as const;
interface Profile {
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string;
  position: string;
  role: string;
  restaurant: string;
  hireDate: string;
  birthDate: string | null;
}
async function profileRequest(body?: unknown, signal?: AbortSignal) {
  const value = await request<Profile>("employee-social/me", {
    method: body ? "PATCH" : "GET",
    body,
    signal,
  });
  if (
    !value ||
    ![
      "firstName",
      "lastName",
      "email",
      "position",
      "role",
      "restaurant",
      "hireDate",
    ].every(
      (k) =>
        typeof (value as unknown as Record<string, unknown>)[k] === "string",
    ) ||
    (value.phone !== null && typeof value.phone !== "string") ||
    (value.birthDate !== null && typeof value.birthDate !== "string")
  )
    throw Error("Invalid profile");
  return value;
}
export function OwnProfile({ onSaved }: { onSaved: () => Promise<void> }) {
  const copy = texts[useLocale()];
  const [profile, setProfile] = useState<Profile>(),
    [firstName, setFirst] = useState(""),
    [lastName, setLast] = useState(""),
    [phone, setPhone] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [saved, setSaved] = useState(false),
    [revision, setRevision] = useState(0);
  const life = useRef<AbortController | null>(null),
    lock = useRef(false);
  useEffect(() => {
    const c = new AbortController();
    life.current = c;
    setError(false);
    profileRequest(undefined, c.signal)
      .then((p) => {
        if (c.signal.aborted) return;
        setProfile(p);
        setFirst(p.firstName);
        setLast(p.lastName);
        setPhone(p.phone ?? "");
      })
      .catch(() => {
        if (!c.signal.aborted) setError(true);
      });
    return () => c.abort();
  }, [revision]);
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(false);
    setSaved(false);
    try {
      if (!firstName.trim() || !lastName.trim()) throw Error("Invalid name");
      const p = await profileRequest(
        {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
        },
        life.current?.signal,
      );
      if (life.current?.signal.aborted) return;
      setProfile(p);
      setFirst(p.firstName);
      setLast(p.lastName);
      setPhone(p.phone ?? "");
      setSaved(true);
      await onSaved();
    } catch {
      if (!life.current?.signal.aborted) setError(true);
    } finally {
      lock.current = false;
      if (!life.current?.signal.aborted) setBusy(false);
    }
  }
  return (
    <section aria-label={copy[0]} className="mt-5 grid gap-4">
      <div className="flex items-center gap-4">
        {profile && (
          <DefaultAvatar
            name={`${profile.firstName} ${profile.lastName}`}
            large
          />
        )}
        <h3 className="font-display text-2xl font-bold">{copy[0]}</h3>
      </div>
      {error && <p role="alert">{copy[12]}</p>}
      {!profile && !error && <p role="status">{copy[13]}</p>}
      {error && !profile && (
        <Button onClick={() => setRevision((v) => v + 1)}>{copy[14]}</Button>
      )}
      {saved && <p role="status">{copy[11]}</p>}
      {profile && (
        <>
          <dl className="grid gap-3">
            {[
              [copy[4], profile.email],
              [copy[5], profile.position],
              [copy[6], profile.role],
              [copy[7], profile.restaurant],
              [copy[8], profile.hireDate.slice(0, 10)],
              [copy[9], profile.birthDate?.slice(0, 10) ?? "—"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-zinc-400">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <fieldset disabled={busy} className="grid gap-4">
              <Field label={copy[1]}>
                <Input
                  required
                  maxLength={255}
                  value={firstName}
                  onChange={(e) => setFirst(e.target.value)}
                />
              </Field>
              <Field label={copy[2]}>
                <Input
                  required
                  maxLength={255}
                  value={lastName}
                  onChange={(e) => setLast(e.target.value)}
                />
              </Field>
              <Field label={copy[3]}>
                <Input
                  type="tel"
                  maxLength={255}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
              <Button type="submit" loading={busy}>
                {copy[10]}
              </Button>
            </fieldset>
          </form>
        </>
      )}
    </section>
  );
}

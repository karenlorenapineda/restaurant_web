import { DefaultAvatar } from "../../components/ui/DefaultAvatar";
import { useEffect, useRef, useState } from "react";
import { isEmployeeAvatarUrl } from "../../api/employeeSocial";
import { uploadFile } from "../files/filesApi";
import { IMAGE_MIME_TYPES, validateFile } from "../files/fileRules";
import { request } from "../../api/client";
import { useLocale } from "../../i18n";
import { Button, Input } from "../../components/ui/controls";
import { Field } from "./shared";
const texts = {
  es: [
    "Mi perfil",
    "Nombre",
    "Apellidos",
    "Correo",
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
    "Email",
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
    "Email",
    "Guardar perfil",
    "Perfil atualizado.",
    "Não foi possível carregar ou guardar o perfil. Tente novamente.",
    "A carregar perfil…",
    "Tentar novamente",
  ],
} as const;
const avatarCopy = {
  es: {
    upload: "Subir foto de perfil",
    replace: "Cambiar foto de perfil",
    remove: "Quitar foto",
    progress: "Subiendo foto de perfil…",
    saved: "Foto de perfil actualizada.",
    invalid: "Selecciona una imagen PNG, JPEG, GIF o WebP de hasta 10 MB.",
    failed: "No se pudo actualizar la foto. Inténtalo de nuevo.",
  },
  en: {
    upload: "Upload profile photo",
    replace: "Change profile photo",
    remove: "Remove photo",
    progress: "Uploading profile photo…",
    saved: "Profile photo updated.",
    invalid: "Choose a PNG, JPEG, GIF or WebP image up to 10 MB.",
    failed: "Could not update the photo. Try again.",
  },
  pt: {
    upload: "Carregar fotografia de perfil",
    replace: "Alterar fotografia de perfil",
    remove: "Remover fotografia",
    progress: "A carregar fotografia de perfil…",
    saved: "Fotografia de perfil atualizada.",
    invalid: "Seleciona uma imagem PNG, JPEG, GIF ou WebP até 10 MB.",
    failed: "Não foi possível atualizar a fotografia. Tenta novamente.",
  },
} as const;

const avatarEndpoint = "employee-social/me/avatar";

interface Profile {
  avatarUrl?: string | null;
  firstName: string;
  lastName: string;
  email: string;
}
async function profileRequest(body?: unknown, signal?: AbortSignal) {
  const value = await request<Profile>("employee-social/me", {
    method: body ? "PATCH" : "GET",
    body,
    signal,
  });
  if (
    !value ||
    typeof value.firstName !== "string" ||
    typeof value.lastName !== "string" ||
    typeof value.email !== "string" ||
    (value.avatarUrl != null && !isEmployeeAvatarUrl(value.avatarUrl))
  )
    throw Error("Invalid profile");
  return value;
}
export function OwnProfile({ onSaved }: { onSaved: () => Promise<void> }) {
  const locale = useLocale();
  const copy = texts[locale];
  const photo = avatarCopy[locale];
  const [avatarAction, setAvatarAction] = useState<"upload" | "remove">();
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [avatarStatus, setAvatarStatus] = useState<
    "saved" | "invalid" | "failed"
  >();
  const [profile, setProfile] = useState<Profile>(),
    [firstName, setFirst] = useState(""),
    [lastName, setLast] = useState(""),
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
        },
        life.current?.signal,
      );
      if (life.current?.signal.aborted) return;
      setProfile(p);
      setFirst(p.firstName);
      setLast(p.lastName);
      setSaved(true);
      await onSaved();
    } catch {
      if (!life.current?.signal.aborted) setError(true);
    } finally {
      lock.current = false;
      if (!life.current?.signal.aborted) setBusy(false);
    }
  }
  async function changeAvatar(file: File | null) {
    const signal = life.current?.signal;
    if (!signal || signal.aborted || lock.current) return;
    if (
      file &&
      (validateFile(file) ||
        !IMAGE_MIME_TYPES.some((type) => type === file.type))
    ) {
      setAvatarStatus("invalid");
      return;
    }
    lock.current = true;
    setAvatarStatus(undefined);
    setAvatarProgress(0);
    setAvatarAction(file ? "upload" : "remove");
    try {
      const result = file
        ? await uploadFile<{ avatarUrl: unknown }>(file, setAvatarProgress, {
            endpoint: `/api/${avatarEndpoint}`,
            signal,
          })
        : await request<{ avatarUrl: unknown }>(avatarEndpoint, {
            method: "DELETE",
            signal,
          });
      if (signal.aborted) return;
      const url = result?.avatarUrl;
      if (url !== null && !isEmployeeAvatarUrl(url))
        throw new Error("Invalid avatar");
      setProfile((current) => current && { ...current, avatarUrl: url });
      setAvatarStatus("saved");
    } catch {
      if (!signal.aborted) setAvatarStatus("failed");
    } finally {
      lock.current = false;
      if (!signal.aborted) setAvatarAction(undefined);
    }
  }

  return (
    <section aria-label={copy[0]} className="mt-5 grid gap-4">
      <div className="flex items-center gap-4">
        {profile && (
          <DefaultAvatar
            name={`${profile.firstName} ${profile.lastName}`}
            src={profile.avatarUrl}
            large
          />
        )}
        <h3 className="font-display text-2xl font-bold">{copy[0]}</h3>
      </div>
      {error && <p role="alert">{copy[6]}</p>}
      {!profile && !error && <p role="status">{copy[7]}</p>}
      {error && !profile && (
        <Button onClick={() => setRevision((v) => v + 1)}>{copy[8]}</Button>
      )}
      {saved && <p role="status">{copy[5]}</p>}
      {profile && (
        <>
          <fieldset
            disabled={busy || Boolean(avatarAction)}
            className="grid gap-2"
          >
            <label className="grid gap-2 text-sm font-semibold">
              {profile.avatarUrl ? photo.replace : photo.upload}
              <Input
                type="file"
                accept={IMAGE_MIME_TYPES.join(",")}
                onChange={(event) => {
                  const input = event.currentTarget;
                  const file = input.files?.[0];
                  input.value = "";
                  if (file) void changeAvatar(file);
                }}
              />
            </label>
            {profile.avatarUrl && (
              <Button
                variant="secondary"
                type="button"
                className="justify-self-start"
                onClick={() => void changeAvatar(null)}
              >
                {photo.remove}
              </Button>
            )}
          </fieldset>
          {avatarAction === "upload" && (
            <progress
              aria-label={photo.progress}
              value={avatarProgress}
              max={100}
              className="w-full"
            />
          )}
          {avatarStatus && (
            <p role={avatarStatus === "saved" ? "status" : "alert"}>
              {photo[avatarStatus]}
            </p>
          )}
          <dl>
            <dt className="text-sm text-zinc-400">{copy[3]}</dt>
            <dd className="break-words">{profile.email}</dd>
          </dl>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <fieldset
              disabled={busy || Boolean(avatarAction)}
              className="grid gap-4"
            >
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
              <Button type="submit" loading={busy}>
                {copy[4]}
              </Button>
            </fieldset>
          </form>
        </>
      )}
    </section>
  );
}

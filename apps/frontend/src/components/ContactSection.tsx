import type { FormEvent } from "react";
import { T, t, useLocale } from "../i18n";
import {
  MOCK_ADDRESS_LABEL,
  MOCK_CONTACT_HIGHLIGHTS,
  MOCK_LOCATION_LABEL,
  RESTAURANT_MAP_URL,
  RESTAURANT_WHATSAPP_URL,
} from "../mocks/restaurantContent";

export function ContactSection() {
  useLocale();
  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const message = [
      `${t("Nombre")}: ${data.get("name")}`,
      `${t("Telefono")}: ${data.get("phone")}`,
      `${t("Mensaje")}: ${data.get("message")}`,
    ].join("\n");
    window.open(`${RESTAURANT_WHATSAPP_URL}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }
  return (
    <section
      id="contacto"
      className="flex min-h-[100svh] items-center bg-[#242424] px-5 py-24 sm:px-6 sm:py-32"
    >
      <div className="mx-auto grid w-full max-w-7xl gap-10 sm:gap-16 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-[#e8b45f] sm:text-base">
            <T>Reservas y localizacion</T>
          </p>
          <h2 className="mt-4 font-display text-4xl font-bold sm:mt-5 sm:text-6xl">
            <T>Ven con tu familia</T>
          </h2>
          <p className="mt-6 max-w-2xl text-base leading-8 text-zinc-300 sm:mt-8 sm:text-lg sm:leading-9">
            <T>
              Tenemos mesas para grupos, pedidos para recoger y atencion para
              celebraciones familiares alrededor de la brasa.
            </T>
          </p>

          <div className="mt-8 grid gap-4">
            {MOCK_CONTACT_HIGHLIGHTS.map((item) => (
              <div
                className="rounded-sm bg-[#333333] p-5 sm:p-7"
                key={t(item.label)}
              >
                <p className="text-xs font-bold uppercase tracking-wide text-[#e8b45f] sm:text-sm">
                  {t(item.label)}
                </p>
                {item.label === "Address" ? (
                  <a className="mt-2 block text-lg font-semibold text-zinc-100 underline decoration-[#e8b45f] underline-offset-4 hover:text-[#e8b45f] sm:mt-3 sm:text-xl" href={RESTAURANT_MAP_URL} target="_blank" rel="noreferrer">
                    {t(item.value)}
                  </a>
                ) : (
                  <p className="mt-2 text-lg font-semibold text-zinc-100 sm:mt-3 sm:text-xl">
                    {t(item.value)}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <a
              className="inline-flex rounded-sm bg-[#e8b45f] px-5 py-3 font-bold text-zinc-950 transition hover:bg-white"
              href={RESTAURANT_MAP_URL}
              rel="noreferrer"
              target="_blank"
            >
              <T>Abrir mapa</T>
            </a>
            <a
              className="inline-flex rounded-sm border border-[#e8b45f] px-5 py-3 font-bold text-white transition hover:bg-[#e8b45f] hover:text-zinc-950"
              href={RESTAURANT_WHATSAPP_URL}
              rel="noreferrer"
              target="_blank"
            >
              WhatsApp
            </a>
          </div>
        </div>

        <div className="grid gap-5">
          <div className="overflow-hidden rounded-sm bg-[#333333] shadow-xl shadow-black/30">
            <div className="grid min-h-80 place-items-center bg-[linear-gradient(135deg,rgba(100,70,20,0.86),rgba(9,9,11,0.96)),url('/images/restaurante_vacio_fuera.png')] bg-cover bg-center p-8 text-center sm:min-h-[28rem] sm:p-10">
              <div>
                <p className="font-display text-5xl font-bold sm:text-6xl">
                  Picasso
                </p>
                <p className="mt-2 text-sm font-semibold uppercase text-[#e8b45f]">
                  <T>Restaurante y asadero</T>
                </p>
                <p className="mt-3 text-zinc-200">{t(MOCK_LOCATION_LABEL)}</p>
                <a className="mt-6 inline-block rounded-md border border-white/20 px-4 py-3 text-sm font-semibold text-white underline decoration-[#e8b45f] underline-offset-4 hover:text-[#e8b45f]" href={RESTAURANT_MAP_URL} target="_blank" rel="noreferrer">
                  {t(MOCK_ADDRESS_LABEL)}
                </a>
              </div>
            </div>
          </div>

          <form className="rounded-sm bg-[#333333] p-5 shadow-xl shadow-black/30 sm:p-8" onSubmit={sendMessage}>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-zinc-200">
                <T>Nombre</T>
                <input
                  className="mt-2 w-full rounded-md border border-zinc-700 bg-zinc-900 px-4 py-3 text-white outline-none transition focus:border-[#e8b45f]"
                  required
                  name="name"
                  placeholder={t("Tu nombre")}
                  type="text"
                />
              </label>
              <label className="block text-sm font-semibold text-zinc-200">
                <T>Telefono</T>
                <input
                  className="mt-2 w-full rounded-md border border-zinc-700 bg-zinc-900 px-4 py-3 text-white outline-none transition focus:border-[#e8b45f]"
                  required
                  name="phone"
                  placeholder={t("Phone number")}
                  type="tel"
                />
              </label>
            </div>
            <label className="mt-5 block text-sm font-semibold text-zinc-200">
              <T>Mensaje</T>
              <textarea
                className="mt-2 min-h-28 w-full rounded-md border border-zinc-700 bg-zinc-900 px-4 py-3 text-white outline-none transition focus:border-[#e8b45f]"
                required
                name="message"
                placeholder={t(
                  "Reserva familiar, pedido para recoger o evento",
                )}
              />
            </label>
            <button
              className="mt-5 rounded-sm bg-[#e8b45f] px-5 py-3 font-bold text-zinc-950 transition hover:bg-white"
              type="submit"
            >
              <T>Enviar mensaje</T>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

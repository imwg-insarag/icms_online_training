import Image from "next/image";
import Link from "next/link";
import { tr } from "@/lib/i18n/core";
import { getCurrentLanguage } from "@/lib/i18n/language";

export default async function Footer() {
  const language = await getCurrentLanguage();
  const t = (en: string, es: string) => tr({ en, es }, language);
  return (
    <footer className="w-full bg-[#0B4A7C]">
      <div className="mx-auto max-w-6xl px-6 py-14">
        <div className="flex flex-col items-center text-center">
          {/* Logo INSARAG (topo) */}
          <Image
            src="/insarag-logo.svg"
            alt="INSARAG"
            width={220}
            height={56}
            className="h-[72px] w-auto"
            priority
          />

          <div className="mt-5 text-sm font-semibold text-white">
            {t("International Search and Rescue Advisory Group", "Grupo Asesor Internacional de Operaciones de Búsqueda y Rescate")}
          </div>
          <div className="mt-1 text-xs text-white/80">
            {t("United Nations Office for the Coordination of Humanitarian Affairs", "Oficina de las Naciones Unidas para la Coordinación de Asuntos Humanitarios")}
          </div>

          {/* Divider */}
          <div className="mt-8 h-px w-full max-w-3xl bg-white/20" />

          {/* Links ativados */}
          <nav className="mt-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-white/90">
            <Link
              href="/#about"
              className="transition hover:text-white hover:underline"
            >
              {t("About", "Acerca de")}
            </Link>
            <a
              href="https://www.insarag.org"
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-white hover:underline"
            >
              insarag.org
            </a>
            <Link
              href="/terms"
              className="transition hover:text-white hover:underline"
            >
              {t("Terms of Use", "Términos de Uso")}
            </Link>
            <Link
              href="/privacy"
              className="transition hover:text-white hover:underline"
            >
              {t("Privacy Policy", "Política de Privacidad")}
            </Link>
          </nav>

          {/* Copyright */}
          <div className="mt-8 text-xs text-white/70">
            © {new Date().getFullYear()} INSARAG. {t("All rights reserved.", "Todos los derechos reservados.")}
          </div>
        </div>
      </div>
    </footer>
  );
}

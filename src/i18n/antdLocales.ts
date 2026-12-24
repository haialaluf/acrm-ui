import type { ConfigProviderProps } from "antd";
import "dayjs/locale/es";
import "dayjs/locale/fr";
import "dayjs/locale/he";
import "dayjs/locale/pt-br";
import en from "antd/es/locale/en_US";
import es from "antd/es/locale/es_ES";
import fr from "antd/es/locale/fr_FR";
import he from "antd/es/locale/he_IL";
import pt from "antd/es/locale/pt_BR";
import type { Language } from "@/stores/uiSlice";

/** The words inside antd's own components: calendars, empty lists, dialogs. */
export const antdLocales: Record<
  Language,
  NonNullable<ConfigProviderProps["locale"]>
> = { en, es, fr, he, pt };

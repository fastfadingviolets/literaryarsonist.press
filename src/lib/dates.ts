import { site } from "../site.config.ts";

const format = new Intl.DateTimeFormat("en-CA", { dateStyle: "long", timeZone: site.timeZone });

export const formatDate = (date: Date) => format.format(date);

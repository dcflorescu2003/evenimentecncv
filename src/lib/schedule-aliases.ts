// Mapare abrevieri materii din exportul aSc Orare la denumiri complete.
// Sortat după lungime descrescătoare pentru a prinde mai întâi "Info AEL" înainte de "Info".
export const SUBJECT_ALIASES: Record<string, string> = {
  "Info AEL": "Informatică AEL",
  "Ef sport": "Educație fizică",
  "St.s-u": "Științe socio umane",
  "Studii sociale": "Științe socio umane",
  "L.rom": "Limba română",
  "L.lat": "Limba latină",
  "Et/TI": "Etică / TIC",
  Ti: "TIC",
  "Ti Inf": "TIC Inf",
  "TIC Inf": "TIC Inf",
  Mate: "Matematică",
  Dirig: "Dirigenție",
  Info: "Informatică",
  Ef: "Educație fizică",
  Bio: "Biologie",
  Fiz: "Fizică",
  Ch: "Chimie",
  Ist: "Istorie",
  Geo: "Geografie",
  Rel: "Religie",
  Le: "Limba engleză",
  Lf: "Limba franceză",
  Lg: "Limba germană",
  Em: "Educație muzicală",
  Ep: "Educație plastică",
};

export function applySubjectAlias(s: string): string {
  return (SUBJECT_ALIASES[s] ?? s).replace(/\bti\b/gi, "TIC");
}

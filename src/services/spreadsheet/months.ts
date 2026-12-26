import type { SheetProfile, WorkbookProfile } from "../../types/finance";
import { shortSheetName, parseSheetCompetence, sheetNameForCompetence } from "../../utils/dates";

const COMPETENCE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface CreateMonthlySheetResult {
  profile: WorkbookProfile;
  sheet: SheetProfile;
  created: boolean;
}

export function createMonthlySheetProfile(
  profile: WorkbookProfile,
  competence: string,
): CreateMonthlySheetResult {
  if (!COMPETENCE_PATTERN.test(competence)) {
    throw new Error("Informe um mês válido para criar a nova aba.");
  }

  const existing = profile.monthlySheets.find((sheet) => sheet.competence === competence);
  if (existing) return { profile, sheet: existing, created: false };

  const name = profile.model === 2 ? shortSheetName(competence) : sheetNameForCompetence(competence);
  if (parseSheetCompetence(name) !== competence) throw new Error("Escolha um ano entre 2000 e 2099.");
  if (!parseSheetCompetence(name) || profile.sheetNames.includes(name)) {
    throw new Error(`Já existe uma aba chamada “${name}”.`);
  }

  const sheet: SheetProfile = {
    name,
    kind: "monthly",
    competence,
    lastTransactionRow: 2,
  };
  const monthlySheets = [...profile.monthlySheets, sheet]
    .sort((a, b) => (b.competence ?? "").localeCompare(a.competence ?? ""));

  return {
    created: true,
    sheet,
    profile: {
      ...profile,
      monthlySheets,
      currentCompetence: monthlySheets[0]?.competence,
    },
  };
}

export function pendingMonthlySheets(profile: WorkbookProfile): SheetProfile[] {
  const originalNames = new Set(profile.sheetNames);
  return profile.monthlySheets.filter((sheet) => !originalNames.has(sheet.name));
}

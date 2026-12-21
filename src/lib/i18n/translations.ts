// src/lib/i18n/translations.ts
// Static UI strings shared by server components (header). Most screens keep
// their own { en: {...}, es: {...} } dictionaries next to the component; the
// other languages come from src/lib/i18n/locales/*.json (see core.ts).
//
// The previous version of this file held ~600 lines of dictionaries that no
// component imported any more; they were removed in the 8-language update.

import type { BilingualText } from '@/lib/types/database';

export const auth = {
  signIn: { en: 'Sign In', es: 'Iniciar Sesión' } as BilingualText,
  signInSignUp: { en: 'Sign In | Sign Up', es: 'Iniciar Sesión | Registrarse' } as BilingualText,
  logout: { en: 'Logout', es: 'Cerrar Sesión' } as BilingualText,
};

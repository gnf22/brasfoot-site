import { EMULADOR } from './firebase';

const ADMIN_EMAIL = 'gnferreira2000@gmail.com';
// conta de admin que só existe no Firebase local de teste
export const ADMIN_TESTE_EMAIL = 'admin@teste.local';

export const isAdminEmail = (email?: string | null): boolean =>
  !!email && (email === ADMIN_EMAIL || (EMULADOR && email === ADMIN_TESTE_EMAIL));

import { db } from '../firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';

export interface UserData {
  uid: string;
  name: string;
  email: string;
  photoURL: string;
  teamId: string | null;
  nationalTeamId?: string | null;
  declaredInterestTeamId?: string | null;
  prestige?: number;
  pendingRenewal?: {
    teamId: string;
    teamName: string;
    years: number;
  } | null;
  // ligação especial de um clube (só quem tem o campo vê)
  ligacao?: {
    teamId: string;
    years: number;
    de?: string;
    falas?: string[];
    hino?: string;      // id do vídeo do YouTube que toca ao atender
    hinoNome?: string;
    assinatura?: string;  // nome escrito na assinatura do contrato
    nomeOficial?: string; // nome do clube no contrato
    cor?: string;         // cor da tela do celular (padrão: cor do clube)
    faixa?: string | null; // faixas na tela do celular (ex.: rubro-negro)
    clausula?: string;    // 3ª cláusula do contrato, própria de cada clube
    tipo?: 'retorno' | 'renovacao'; // renovacao: ele já é o técnico do clube e o contrato venceu
  } | null;
}

export const checkAndAddUser = async (user: any): Promise<UserData> => {
  const userRef = doc(db, 'users', user.uid);
  const userDoc = await getDoc(userRef);

  if (!userDoc.exists()) {
    const newUser: UserData = {
      uid: user.uid,
      name: user.displayName || 'Sem Nome',
      email: user.email || '',
      photoURL: user.photoURL || '',
      teamId: null,
      prestige: 100,
    };
    await setDoc(userRef, newUser);
    return newUser;
  }
  
  const data = userDoc.data() as UserData;
  if (data.prestige === undefined) {
    data.prestige = 100;
  }
  return data;
};

// src/services/cacheService.ts
import { collection, doc, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../firebase';

type Listener<T> = (data: T) => void;

const todosCaches = new Set<SubscriptionCache<any>>();

class SubscriptionCache<T> {
  private uidInicio: string | null = null;
  private listeners: Set<Listener<T>> = new Set();
  private cachedData: T | null = null;
  private unsubscribe: Unsubscribe | null = null;
  private startSubscription: (onUpdate: (data: T) => void) => Unsubscribe;
  private disconnectTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(startSubscription: (onUpdate: (data: T) => void) => Unsubscribe) {
    this.startSubscription = startSubscription;
    todosCaches.add(this);
  }

  private ligar() {
    this.uidInicio = auth.currentUser?.uid ?? null;
    this.unsubscribe = this.startSubscription((data) => {
      this.cachedData = data;
      this.listeners.forEach((l) => l(data));
    });
  }

  // As regras exigem login: um listener aberto com outro usuário (ou antes do login)
  // é cortado pelo Firestore com permission-denied. Religa quando o usuário muda.
  public aoTrocarUsuario(uid: string) {
    if (this.unsubscribe && this.uidInicio !== uid) {
      this.unsubscribe();
      this.ligar();
    }
  }

  public subscribe(listener: Listener<T>): () => void {
    if (this.disconnectTimeout) {
      clearTimeout(this.disconnectTimeout);
      this.disconnectTimeout = null;
    }

    if (this.cachedData !== null) {
      listener(this.cachedData);
    }
    this.listeners.add(listener);

    if (!this.unsubscribe) this.ligar();

    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.disconnectTimeout = setTimeout(() => {
          if (this.listeners.size === 0 && this.unsubscribe) {
            this.unsubscribe();
            this.unsubscribe = null;
          }
        }, 30000); // 30 segundos de retenção no cache sem conexões ativas
      }
    };
  }

  public getCached(): T | null {
    return this.cachedData;
  }
}

onAuthStateChanged(auth, (u) => {
  if (u) todosCaches.forEach((c) => c.aoTrocarUsuario(u.uid));
});

// 1. Teams Cache (collection 'teams')
export const teamsCache = new SubscriptionCache<any[]>((onUpdate) => {
  return onSnapshot(collection(db, 'teams'), (snapshot) => {
    const list = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    list.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
    onUpdate(list);
  });
});

// 2. National Teams Cache (collection 'national_teams')
export const nationalTeamsCache = new SubscriptionCache<any[]>((onUpdate) => {
  return onSnapshot(collection(db, 'national_teams'), (snapshot) => {
    const list = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    list.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
    onUpdate(list);
  });
});

// 3. Users Cache (collection 'users')
export const usersCache = new SubscriptionCache<any[]>((onUpdate) => {
  return onSnapshot(collection(db, 'users'), (snapshot) => {
    const list = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    onUpdate(list);
  });
});

// 4. Global Settings Cache (doc 'settings/global')
export const globalSettingsCache = new SubscriptionCache<any>((onUpdate) => {
  return onSnapshot(doc(db, 'settings', 'global'), (docSnap) => {
    if (docSnap.exists()) {
      onUpdate(docSnap.data());
    } else {
      onUpdate({});
    }
  });
});

// 5. Tournaments Cache (doc 'tournaments/current')
export const tournamentsCache = new SubscriptionCache<any>((onUpdate) => {
  return onSnapshot(doc(db, 'tournaments', 'current'), (docSnap) => {
    if (docSnap.exists()) {
      onUpdate(docSnap.data());
    } else {
      onUpdate(null);
    }
  });
});

// 6. Season Cache (doc 'settings/season')
export const seasonCache = new SubscriptionCache<any>((onUpdate) => {
  return onSnapshot(doc(db, 'settings', 'season'), (docSnap) => {
    if (docSnap.exists()) {
      onUpdate(docSnap.data());
    } else {
      onUpdate({ currentYear: 2026, status: 'ongoing' });
    }
  });
});

// 7. Escolha dos técnicos: um doc por contexto ('settings/escolha', 'settings/escolha_euro_copa', ...)
// se a primeira leitura sair antes do login terminar, tenta de novo
const criarEscolhaCache = (docId: string) => new SubscriptionCache<any>((onUpdate) => {
  let unsub: Unsubscribe = () => {};
  let ativo = true;
  const ligar = () => {
    unsub = onSnapshot(
      doc(db, 'settings', docId),
      (docSnap) => onUpdate(docSnap.exists() ? docSnap.data() : null),
      () => { if (ativo) setTimeout(ligar, 2000); }
    );
  };
  ligar();
  return () => { ativo = false; unsub(); };
});
export const escolhaCaches = {
  clubes: criarEscolhaCache('escolha'),
  euro_copa: criarEscolhaCache('escolha_euro_copa'),
  world_cup: criarEscolhaCache('escolha_world_cup'),
};
export const escolhaCache = escolhaCaches.clubes;

// Contagem pública de candidaturas por time (só números, sem nomes)
const criarContagemCache = (docId: string) => new SubscriptionCache<Record<string, number>>((onUpdate) =>
  onSnapshot(doc(db, 'settings', docId), (s) => {
    const times = (s.exists() ? s.data().times : null) || {};
    // incrementos concorrentes podem deixar zeros/negativos: mostra só o que for positivo
    onUpdate(Object.fromEntries(Object.entries(times).filter(([, n]) => (n as number) > 0)) as Record<string, number>);
  }));
export const contagemCaches = {
  clubes: criarContagemCache('contagem_clubes'),
  euro_copa: criarContagemCache('contagem_euro_copa'),
  world_cup: criarContagemCache('contagem_world_cup'),
};

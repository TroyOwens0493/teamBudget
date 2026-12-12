import {
  browserLocalPersistence,
  onIdTokenChanged,
  setPersistence,
  type User,
} from "firebase/auth";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

import {
  loginWithEmail,
  logoutCurrentUser,
  registerWithEmail,
  sendPasswordReset,
  sendEmailVerificationLink,
  reloadUser,
  type RegisterInput,
} from "~/lib/auth.client";
import { getFirebaseClientServices, isFirebaseClientAvailable } from "~/lib/firebase.client";
import { clearCachedUserData } from "~/pwa/clear-user-data";
import { ensureUserProfileForAuthUser } from "~/lib/user-profile.client";

const AUTH_TOKEN_COOKIE_NAME = "team_budget_id_token";

function setAuthTokenCookie(idToken: string): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${AUTH_TOKEN_COOKIE_NAME}=${encodeURIComponent(idToken)}; Path=/; SameSite=Lax${secure}`;
}

function clearAuthTokenCookie(): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${AUTH_TOKEN_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

type AuthContextValue = {
  user: AuthenticatedUser | null;
  initializing: boolean;
  register: (input: RegisterInput) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
};

type AuthenticatedUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
};

function toAuthenticatedUser(user: User | null): AuthenticatedUser | null {
  if (!user) {
    return null;
  }

  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    emailVerified: user.emailVerified || false,
  };
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [initializing, setInitializing] = useState<boolean>(true);
  const isRegisteringRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isFirebaseClientAvailable()) {
      return;
    }

    let isMounted = true;
    let unsubscribe: (() => void) | null = null;

    const initAuth = async () => {
      try {
        const { auth } = getFirebaseClientServices();

        await setPersistence(auth, browserLocalPersistence);

        unsubscribe = onIdTokenChanged(auth, async (nextUser) => {
          if (!isMounted) {
            return;
          }

          if (isRegisteringRef.current) {
            return;
          }

          if (nextUser) {
            void ensureUserProfileForAuthUser(nextUser).catch((error: unknown) => {
              console.error("Failed to initialize user profile", error);
            });

            try {
              setAuthTokenCookie(await nextUser.getIdToken());
            } catch (error) {
              console.error("Could not refresh Firebase auth token cookie", error);
            }
          } else {
            clearAuthTokenCookie();
          }

          setUser(toAuthenticatedUser(nextUser));
          setInitializing(false);
        });
      } catch {
        if (isMounted) {
          setUser(null);
          setInitializing(false);
        }
      }
    };

    void initAuth();

    return () => {
      isMounted = false;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      initializing,
      register: async (input: RegisterInput) => {
        isRegisteringRef.current = true;

        try {
          const credential = await registerWithEmail(input);

          try {
            await ensureUserProfileForAuthUser(credential.user);
          } catch (error: unknown) {
            console.error("Failed to initialize user profile", error);
          }

          setUser(toAuthenticatedUser(credential.user));
          setInitializing(false);
        } finally {
          isRegisteringRef.current = false;
        }
      },
      login: async (email: string, password: string) => {
        await loginWithEmail(email, password);
      },
      logout: async () => {
        clearAuthTokenCookie();
        await clearCachedUserData().catch((error: unknown) => {
          console.warn("Could not clear cached user data on logout", error);
        });
        await logoutCurrentUser();
      },
      resetPassword: async (email: string) => {
        await sendPasswordReset(email);
      },
      sendVerificationEmail: async () => {
        await sendEmailVerificationLink();
      },
      refreshEmailVerification: async () => {
        await reloadUser();
        const { auth } = getFirebaseClientServices();
        const refreshedUser = auth.currentUser;
        if (!refreshedUser) {
          return false;
        }

        const verified = refreshedUser.emailVerified;
        setAuthTokenCookie(await refreshedUser.getIdToken(true));
        setUser(toAuthenticatedUser(refreshedUser));
        return verified;
      },
    }),
    [initializing, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }

  return context;
}

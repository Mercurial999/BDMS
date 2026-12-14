import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  clearAuthStorage,
  getStoredUser,
  getToken,
  setStoredUser,
  setToken,
} from "../lib/storage";
import { getPermissions } from "../services/authService";

import type { AuthUser } from "../types/auth.types";

import { AuthContext } from "./AuthContext";

interface AuthProviderProps {
  children: ReactNode;
}

interface PermissionState {
  token: string | null;
  permissions: string[];
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [token, setAuthToken] = useState<string | null>(() => getToken());

  const [user, setUser] = useState<AuthUser | null>(() =>
    getStoredUser<AuthUser>(),
  );
  const [permissionState, setPermissionState] = useState<PermissionState>({
    token: null,
    permissions: [],
  });

  useEffect(() => {
    if (!token) {
      return;
    }

    let isCurrent = true;

    void getPermissions()
      .then((nextPermissions) => {
        if (isCurrent) {
          setPermissionState({ token, permissions: nextPermissions });
        }
      })
      .catch(() => {
        if (isCurrent) {
          setPermissionState({ token, permissions: [] });
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [token]);

  function login(newToken: string, newUser: AuthUser): void {
    setToken(newToken);
    setStoredUser(newUser);

    setAuthToken(newToken);
    setUser(newUser);
  }

  function logout(): void {
    clearAuthStorage();

    setAuthToken(null);
    setUser(null);
  }

  const isAuthenticated = Boolean(token);

  const value = useMemo(() => {
    const permissions =
      permissionState.token === token ? permissionState.permissions : [];

    return {
      user,
      token,
      isAuthenticated,
      login,
      logout,
      permissions,
      hasPermission: (permission: string) => permissions.includes(permission),
    };
  }, [user, token, isAuthenticated, permissionState]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

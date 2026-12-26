// src/context/AuthContext.js
import React, { createContext, useContext, useState } from "react";
import { clearSessionData } from "../firebase/dataCache";

const AuthContext = createContext(null);

export function canAccessMenu(role, menu) {
  if (role === "suser") return true;
  if (menu === "inventory") return role === "admin" || role === "user";
  if (menu === "products") return role === "admin";
  return menu === "sales" || menu === "history";
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = sessionStorage.getItem("mbj_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const login = (userData) => {
    clearSessionData();
    setUser(userData);
    sessionStorage.setItem("mbj_user", JSON.stringify(userData));
  };

  const logout = () => {
    clearSessionData();
    setUser(null);
    sessionStorage.removeItem("mbj_user");
  };

  const canSee = (menu) => !!user && canAccessMenu(user.role, menu);

  return (
    <AuthContext.Provider value={{ user, login, logout, canSee }}>{children}</AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

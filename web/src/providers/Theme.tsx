import { createContext, useContext, useEffect, useState } from "react";
import { hexToHsl, isValidHex } from "@/utils/colorUtils";

export type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  primaryColor: string;
  setPrimaryColor: (color: string) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);
export const DEFAULT_PRIMARY_COLOR = "#1c6c6d";

// Read before the first render, so the app never paints in the wrong theme.
// index.html applies the same theme class before the app loads.
const initialTheme = (): Theme => {
  const saved = localStorage.getItem("theme");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

const initialPrimaryColor = () => {
  const saved = localStorage.getItem("primaryColor");
  return saved && isValidHex(saved) ? saved : DEFAULT_PRIMARY_COLOR;
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [primaryColor, setPrimaryColorState] = useState<string>(initialPrimaryColor);

  // Apply theme class
  useEffect(() => {
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  // Apply primary color CSS variables
  useEffect(() => {
    if (!isValidHex(primaryColor)) return;

    const { h, s, l } = hexToHsl(primaryColor);
    const root = document.documentElement;

    root.style.setProperty('--primary-h', h.toString());
    root.style.setProperty('--primary-s', `${s}%`);
    root.style.setProperty('--primary-l', `${l}%`);

    localStorage.setItem("primaryColor", primaryColor);
  }, [primaryColor]);

  const setPrimaryColor = (color: string) => {
    if (isValidHex(color)) {
      setPrimaryColorState(color);
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, primaryColor, setPrimaryColor }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);

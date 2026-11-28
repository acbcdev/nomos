import { availableBusinessLinks, type BusinessNavigationKey } from "./business-navigation-links";

type Props = {
  business: { enabled_modules: string[] } | null;
  permissions?: Record<string, boolean> | null;
  active: BusinessNavigationKey;
};

export function BusinessNavigation({ business, permissions, active }: Props) {
  const available = availableBusinessLinks(business?.enabled_modules, permissions);
  return (
    <nav className="business-nav" aria-label="Módulos disponibles">
      {available.map((link) => (
        <a key={link.key} href={link.href} aria-current={link.key === active ? "page" : undefined}>
          {link.label}
        </a>
      ))}
    </nav>
  );
}

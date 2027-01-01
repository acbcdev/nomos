import type { MouseEventHandler } from "react";
import { availableBusinessLinks, type BusinessNavigationKey } from "./business-navigation-links";

export type BusinessDestination = BusinessNavigationKey | "inicio";
export type BusinessLink = ReturnType<typeof availableBusinessLinks>[number];

const groups = [
  { label: "Servicio", modules: ["pedidos", "mesas", "encargos"] },
  { label: "Gestión", modules: ["inventario", "gastos", "notas", "configuracion"] },
];

type Props = {
  links: BusinessLink[];
  active: BusinessDestination;
  onNavigate?: MouseEventHandler<HTMLAnchorElement>;
};

function Destination({
  href,
  current,
  label,
  onNavigate,
}: {
  href: string;
  current: boolean;
  label: string;
  onNavigate?: MouseEventHandler<HTMLAnchorElement>;
}) {
  return (
    <li>
      <a
        className="relative block py-[0.3125rem] text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:before:absolute aria-[current=page]:before:top-1/2 aria-[current=page]:before:-left-8 aria-[current=page]:before:h-px aria-[current=page]:before:w-4 aria-[current=page]:before:bg-(--nav-mark)"
        href={href}
        aria-current={current ? "page" : undefined}
        onClick={onNavigate}
      >
        {label}
      </a>
    </li>
  );
}

/** Pedidos and Mesas are the same screen: one destination, named after what the business uses. */
function destinations(links: BusinessLink[]) {
  const tables = links.find((link) => link.key === "mesas");
  return links.flatMap((link) => {
    if (link.key === "mesas" && links.some(({ key }) => key === "pedidos")) return [];
    if (link.key === "pedidos") return [{ ...link, label: tables ? "Mesas" : "Ventas" }];
    return [link];
  });
}
const sameScreen = (key: BusinessDestination) => (key === "mesas" ? "pedidos" : key);

// Text sidebar: Inicio leads Servicio; groups without authorized destinations disappear.
export function BusinessNavigation({ links, active, onNavigate }: Props) {
  return (
    <nav aria-label="Módulos disponibles">
      {groups.map((group, index) => {
        const items = destinations(links).filter((link) => group.modules.includes(link.key));
        if (!items.length && index > 0) return null;
        return (
          <section key={group.label}>
            <p className={`${index ? "mt-8" : "mt-12"} mb-2 text-xs text-faint`}>{group.label}</p>
            <ul>
              {index === 0 && (
                <Destination
                  href="/"
                  label="Inicio"
                  current={active === "inicio"}
                  onNavigate={onNavigate}
                />
              )}
              {items.map((link) => (
                <Destination
                  key={link.key}
                  href={link.href}
                  label={link.label}
                  current={sameScreen(active) === sameScreen(link.key)}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </nav>
  );
}
